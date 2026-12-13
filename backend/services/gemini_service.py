"""Multi-provider LLM integration with 4-provider automatic failover, OmniRoute, and Google Gemini SDK."""

from __future__ import annotations

import json
import logging
import re
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Callable

from google import genai
from google.genai import types
from openai import APIConnectionError, APIStatusError, APITimeoutError, OpenAI

from config import RULEBOOKS_DIR, settings
from schemas import (
    ClientResearchResult,
    HeatmapDimension,
    ProposalData,
    SourceCitation,
    TokenUsage,
    WinTheme,
)

logger = logging.getLogger(__name__)

FAILOVER_STATUS_CODES = {402, 429, 500, 502, 503}


class GeminiConfigError(RuntimeError):
    """Raised when required LLM provider configuration / API keys are missing."""


class GeminiServiceError(RuntimeError):
    """Raised when all configured LLM providers fail."""


def _get_client() -> genai.Client:
    api_key = settings.gemini_api_key
    if not api_key:
        raise GeminiConfigError(
            "GEMINI_API_KEY is not configured. Please set it in backend/.env and restart the backend server."
        )
    timeout_ms = int(settings.llm_timeout_seconds * 1000)
    return genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(timeout=timeout_ms),
    )


def load_rulebook(industry_mode: str, custom_industry_name: str = "") -> dict[str, Any]:
    """Load the domain rulebook JSON for tool_design, robotics, hybrid, or custom."""
    if industry_mode == "tool_design":
        path = RULEBOOKS_DIR / "tool_design.json"
        return json.loads(path.read_text(encoding="utf-8"))
    if industry_mode == "robotics":
        path = RULEBOOKS_DIR / "robotics.json"
        return json.loads(path.read_text(encoding="utf-8"))
    if industry_mode == "hybrid":
        td = json.loads((RULEBOOKS_DIR / "tool_design.json").read_text(encoding="utf-8"))
        rb = json.loads((RULEBOOKS_DIR / "robotics.json").read_text(encoding="utf-8"))
        uni = json.loads((RULEBOOKS_DIR / "universal_template.json").read_text(encoding="utf-8"))
        return {
            "industry_id": "hybrid",
            "display_name": "Hybrid Turnkey (Tool Design + Robotics & Automation)",
            "description": "Integrated turnkey BIW/industrial tooling and robotic automation cell engineering.",
            "tooling_types": td.get("tooling_types", []),
            "application_types": rb.get("application_types", []),
            "technical_standards": td.get("technical_standards", []) + rb.get("technical_standards", []),
            "mandatory_deliverables": td.get("mandatory_deliverables", []) + rb.get("mandatory_deliverables", []),
            "minimum_viable_fields": uni.get("minimum_viable_fields", []),
            "discovery_dimensions": rb.get("discovery_dimensions", []),
            "standard_assumptions": td.get("standard_assumptions", []) + rb.get("standard_assumptions", []),
            "standard_exclusions": td.get("standard_exclusions", []) + rb.get("standard_exclusions", []),
            "integrity_rules": td.get("integrity_rules", []) + rb.get("integrity_rules", []),
        }
    uni = json.loads((RULEBOOKS_DIR / "universal_template.json").read_text(encoding="utf-8"))
    if custom_industry_name:
        uni["display_name"] = f"Custom Industry: {custom_industry_name}"
    return uni


def _call_with_retry(fn, max_attempts: int = 3):
    """Execute a Gemini API call with exponential backoff on transient rate/server errors."""
    last_exc: Exception | None = None
    for attempt in range(max_attempts):
        try:
            return fn()
        except Exception as exc:
            last_exc = exc
            msg = str(exc).lower()
            transient = any(
                token in msg
                for token in ("429", "503", "500", "rate", "quota", "resource_exhausted", "unavailable", "timeout")
            )
            if not transient or attempt == max_attempts - 1:
                break
            time.sleep(1.5 * (2**attempt))
    raise GeminiServiceError(f"Gemini request failed: {last_exc}") from last_exc


def _strip_code_fences(text: str) -> str:
    """Strip reasoning tags and ```json / ``` markdown fences before JSON parsing."""
    cleaned = re.sub(r"<think>[\s\S]*?</think>", "", text or "", flags=re.IGNORECASE).strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json|JSON)?\s*\n?", "", cleaned)
        cleaned = re.sub(r"\n?```\s*$", "", cleaned)
    return cleaned.strip()


def _extract_json_from_text(text: str) -> dict[str, Any]:
    """Robustly parse JSON object from raw text or fenced ```json blocks."""
    if not text:
        return {}
    stripped = _strip_code_fences(text)
    try:
        parsed = json.loads(stripped)
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        pass

    fence_match = re.search(r"```(?:json|JSON)?\s*([\s\S]*?)\s*```", text, flags=re.DOTALL)
    if fence_match:
        inner = _strip_code_fences(fence_match.group(1))
        try:
            parsed = json.loads(inner)
            if isinstance(parsed, dict):
                return parsed
        except json.JSONDecodeError:
            pass

    brace_start = stripped.find("{")
    brace_end = stripped.rfind("}")
    if brace_start != -1 and brace_end > brace_start:
        candidate = stripped[brace_start : brace_end + 1]
        try:
            parsed = json.loads(candidate)
            if isinstance(parsed, dict):
                return parsed
        except json.JSONDecodeError:
            pass
    return {}


PROVIDER_LABELS: dict[str, str] = {
    "nvidia": "NVIDIA NIM",
    "openrouter": "OpenRouter",
    "groq": "Groq",
    "omniroute": "OmniRoute",
    "gemini": "Gemini API",
}


def _build_token_usage(
    provider: str,
    model_name: str,
    input_tokens: int = 0,
    output_tokens: int = 0,
    total_tokens: int = 0,
) -> dict[str, Any]:
    in_tok = int(input_tokens or 0)
    out_tok = int(output_tokens or 0)
    tot_tok = int(total_tokens or (in_tok + out_tok))
    return {
        "model": model_name,
        "input_tokens": in_tok,
        "output_tokens": out_tok,
        "total_tokens": tot_tok,
        "powered_by": PROVIDER_LABELS.get(provider, provider or "AI"),
        "provider": provider,
    }


def _extract_token_usage(response: Any, model_name: str, provider: str = "gemini") -> dict[str, Any]:
    """Extract real prompt/candidate/total token counts from google-genai usage_metadata."""
    meta = getattr(response, "usage_metadata", None)
    prompt_tok = int(getattr(meta, "prompt_token_count", 0) or 0)
    cand_tok = int(getattr(meta, "candidates_token_count", 0) or 0)
    total_tok = int(getattr(meta, "total_token_count", 0) or (prompt_tok + cand_tok))
    return _build_token_usage(
        provider=provider,
        model_name=model_name or settings.gemini_model,
        input_tokens=prompt_tok,
        output_tokens=cand_tok,
        total_tokens=total_tok,
    )


def _is_failover_exception(exc: Exception) -> bool:
    """Return True if an exception warrants skipping to the next provider (429/402/5xx/timeout/JSON)."""
    if isinstance(exc, (APITimeoutError, APIConnectionError, TimeoutError, json.JSONDecodeError)):
        return True
    if isinstance(exc, APIStatusError) and exc.status_code in FAILOVER_STATUS_CODES:
        return True
    status = getattr(exc, "status_code", None) or getattr(exc, "code", None)
    if isinstance(status, int) and status in FAILOVER_STATUS_CODES:
        return True
    msg = str(exc).lower()
    return any(
        token in msg
        for token in (
            "429",
            "402",
            "500",
            "502",
            "503",
            "timeout",
            "timed out",
            "rate",
            "quota",
            "resource_exhausted",
            "unavailable",
            "billing",
            "invalid json",
            "connection",
        )
    )


def _get_openai_provider_config(provider_name: str) -> dict[str, str] | None:
    if provider_name == "nvidia":
        if not settings.nvidia_api_key:
            return None
        return {
            "provider": "nvidia",
            "base_url": settings.nvidia_base_url,
            "api_key": settings.nvidia_api_key,
            "model": settings.nvidia_model,
        }
    if provider_name == "openrouter":
        if not settings.openrouter_api_key:
            return None
        return {
            "provider": "openrouter",
            "base_url": settings.openrouter_base_url,
            "api_key": settings.openrouter_api_key,
            "model": settings.openrouter_model,
        }
    if provider_name == "groq":
        if not settings.groq_api_key:
            return None
        return {
            "provider": "groq",
            "base_url": settings.groq_base_url,
            "api_key": settings.groq_api_key,
            "model": settings.groq_model,
        }
    if provider_name == "omniroute":
        return {
            "provider": "omniroute",
            "base_url": settings.omniroute_base_url,
            "api_key": settings.omniroute_api_key or "omniroute",
            "model": settings.omniroute_model,
        }
    return None


def _resolve_provider_sequence() -> list[str]:
    """Build ordered list of providers to attempt based on LLM_PROVIDER and LLM_FAILOVER_CHAIN."""
    mode = settings.llm_provider
    if mode == "omniroute":
        return ["omniroute"]
    if mode == "gemini":
        if not settings.gemini_api_key:
            raise GeminiConfigError(
                "GEMINI_API_KEY is not configured. Please set it in backend/.env and restart the backend server."
            )
        return ["gemini"]

    sequence: list[str] = []
    for name in settings.llm_failover_chain:
        if name == "gemini":
            if settings.gemini_api_key and "gemini" not in sequence:
                sequence.append("gemini")
        elif _get_openai_provider_config(name) is not None and name not in sequence:
            sequence.append(name)

    if not sequence:
        raise GeminiConfigError(
            "No LLM provider credentials configured. Set NVIDIA_API_KEY, OPENROUTER_API_KEY, GROQ_API_KEY, or GEMINI_API_KEY (or set LLM_PROVIDER=omniroute)."
        )
    return sequence


def _call_openai_compatible(
    cfg: dict[str, str],
    prompt: str,
    system_instruction: str = "",
    temperature: float = 0.2,
) -> tuple[str, dict[str, Any]]:
    client = OpenAI(
        base_url=cfg["base_url"],
        api_key=cfg["api_key"],
        timeout=settings.llm_timeout_seconds,
        max_retries=0,
    )
    messages: list[dict[str, str]] = []
    if system_instruction:
        messages.append({"role": "system", "content": system_instruction})
    messages.append({"role": "user", "content": prompt})

    response = client.chat.completions.create(
        model=cfg["model"],
        messages=messages,  # type: ignore[arg-type]
        temperature=temperature,
        timeout=settings.llm_timeout_seconds,
    )
    choices = getattr(response, "choices", None) or []
    raw_text = (choices[0].message.content if choices and choices[0].message else "") or ""
    usage = getattr(response, "usage", None)
    model_used = str(getattr(response, "model", None) or cfg["model"])
    token_usage = _build_token_usage(
        provider=cfg["provider"],
        model_name=model_used,
        input_tokens=int(getattr(usage, "prompt_tokens", 0) or 0),
        output_tokens=int(getattr(usage, "completion_tokens", 0) or 0),
        total_tokens=int(getattr(usage, "total_tokens", 0) or 0),
    )
    return raw_text, token_usage


def _extract_error_status(exc: Exception) -> str:
    if isinstance(exc, (APITimeoutError, TimeoutError)):
        return "timeout"
    status = getattr(exc, "status_code", None) or getattr(exc, "code", None)
    if status is not None:
        return str(status)
    msg = str(exc)
    m = re.search(r"\b(400|401|402|403|404|429|500|502|503)\b", msg)
    if m:
        return m.group(1)
    low = msg.lower()
    if "invalid json" in low or isinstance(exc, json.JSONDecodeError):
        return "invalid_json"
    if "timeout" in low or "timed out" in low:
        return "timeout"
    return type(exc).__name__


def _call_gemini_json(
    prompt: str,
    system_instruction: str = "",
    temperature: float = 0.2,
    prefer_pro: bool = False,
    prefer_grounding: bool = False,
) -> tuple[str, dict[str, Any], list[SourceCitation], bool]:
    client = _get_client()
    if prefer_pro and settings.llm_provider == "gemini" and settings.gemini_pro_model:
        primary_model = settings.gemini_pro_model
    else:
        primary_model = settings.gemini_model

    def _invoke(model_name: str, use_grounding: bool):
        cfg_kwargs: dict[str, Any] = {"temperature": temperature}
        if use_grounding:
            cfg_kwargs["tools"] = [{"google_search": {}}]
        else:
            cfg_kwargs["response_mime_type"] = "application/json"
        if system_instruction:
            cfg_kwargs["system_instruction"] = system_instruction
        return client.models.generate_content(
            model=model_name,
            contents=prompt,
            config=types.GenerateContentConfig(**cfg_kwargs),
        )

    used_model = primary_model
    sources: list[SourceCitation] = []
    grounded = False

    if prefer_grounding:
        try:
            response = _invoke(used_model, use_grounding=True)
            sources = _extract_grounding_sources(response)
            grounded = True
        except Exception:
            response = _invoke(used_model, use_grounding=False)
    else:
        try:
            response = _invoke(primary_model, use_grounding=False)
        except Exception:
            if primary_model != settings.gemini_model:
                used_model = settings.gemini_model
                response = _invoke(settings.gemini_model, use_grounding=False)
            else:
                raise

    raw_text = getattr(response, "text", "") or ""
    token_usage = _extract_token_usage(response, used_model, provider="gemini")
    return raw_text, token_usage, sources, grounded


def generate_json_with_failover(
    prompt: str,
    system_instruction: str = "",
    temperature: float = 0.2,
    prefer_pro: bool = False,
    validate_fn: Callable[[dict[str, Any]], bool] | None = None,
    prefer_grounding: bool = False,
    return_meta: bool = False,
) -> tuple[dict[str, Any], dict[str, Any], str] | tuple[dict[str, Any], dict[str, Any], str, list[SourceCitation], bool]:
    """Execute a JSON generation prompt across the configured provider chain with 90s timeout & auto-failover."""
    sequence = _resolve_provider_sequence()
    errors: list[str] = []

    for provider_name in sequence:
        if provider_name == "gemini":
            target_model = (
                settings.gemini_pro_model
                if (prefer_pro and settings.llm_provider == "gemini" and settings.gemini_pro_model)
                else settings.gemini_model
            )
            cfg = None
        else:
            cfg = _get_openai_provider_config(provider_name)
            if cfg is None:
                continue
            target_model = cfg["model"]

        print(f"[LLM] Trying provider={provider_name} model={target_model}", flush=True)
        try:
            sources: list[SourceCitation] = []
            grounded = False
            if provider_name == "gemini":
                raw_text, token_usage, sources, grounded = _call_gemini_json(
                    prompt=prompt,
                    system_instruction=system_instruction,
                    temperature=temperature,
                    prefer_pro=prefer_pro,
                    prefer_grounding=prefer_grounding,
                )
            else:
                raw_text, token_usage = _call_openai_compatible(
                    cfg=cfg,  # type: ignore[arg-type]
                    prompt=prompt,
                    system_instruction=system_instruction,
                    temperature=temperature,
                )

            parsed = _extract_json_from_text(raw_text)
            if not parsed:
                raise ValueError(f"{provider_name} returned invalid JSON")
            if validate_fn and not validate_fn(parsed):
                raise ValueError(f"{provider_name} returned JSON missing required fields (invalid JSON)")

            print(
                f"[LLM] Succeeded provider={provider_name} model={token_usage['model']} tokens={token_usage['total_tokens']}",
                flush=True,
            )
            if return_meta:
                return parsed, token_usage, raw_text, sources, grounded
            return parsed, token_usage, raw_text
        except GeminiConfigError:
            raise
        except Exception as exc:
            status_str = _extract_error_status(exc)
            short_reason = re.sub(r"\s+", " ", str(exc)).strip()[:140]
            print(
                f"[LLM] Skipped provider={provider_name} status={status_str} reason={short_reason}",
                flush=True,
            )
            err_detail = f"{provider_name}: {type(exc).__name__} - {short_reason}"
            errors.append(err_detail)
            logger.warning("LLM provider '%s' failed (%s); skipping to next provider.", provider_name, status_str)
            if len(sequence) == 1:
                raise GeminiServiceError(f"LLM request failed ({err_detail})") from exc
            continue

    raise GeminiServiceError("All configured LLM providers failed: " + " | ".join(errors))


def _extract_grounding_sources(response: Any) -> list[SourceCitation]:
    """Extract verified source titles and URLs from Gemini Grounding metadata."""
    sources: list[SourceCitation] = []
    seen_urls: set[str] = set()

    candidates = getattr(response, "candidates", None) or []
    for candidate in candidates:
        metadata = getattr(candidate, "grounding_metadata", None)
        if not metadata:
            continue
        chunks = getattr(metadata, "grounding_chunks", None) or []
        for chunk in chunks:
            web = getattr(chunk, "web", None)
            if not web:
                continue
            url = (getattr(web, "uri", None) or "").strip()
            title = (getattr(web, "title", None) or "").strip() or url
            if url and url not in seen_urls:
                seen_urls.add(url)
                sources.append(SourceCitation(title=title, url=url, snippet="Verified via Google Search Grounding"))
    return sources


def _is_quota_or_grounding_error(exc: Exception) -> bool:
    """Return True if an exception reflects a 429 / RESOURCE_EXHAUSTED / grounding quota error."""
    msg = str(exc).lower()
    return any(
        token in msg
        for token in ("429", "resource_exhausted", "quota", "grounding", "billing")
    )


def research_client(
    client_name: str,
    plant_location: str = "",
    industry_mode: str = "robotics",
    custom_industry_name: str = "",
) -> ClientResearchResult:
    """Run live Google Search Grounding when Gemini is available, failing over to the multi-provider chain."""
    rulebook = load_rulebook(industry_mode, custom_industry_name)
    domain_label = custom_industry_name or rulebook.get("display_name", industry_mode)

    location_clause = f" (focusing on plant/region: {plant_location})" if plant_location else ""
    base_schema_prompt = f"""Organization: "{client_name}"{location_clause}
Target Proposal Domain: {domain_label}

Return ONLY a valid JSON object (no extra prose outside JSON) with this exact structure:
{{
  "overview": "Concise 2-3 sentence company overview covering core product lines and market position.",
  "manufacturing_footprint": ["Plant or regional manufacturing hub 1", "Plant or hub 2"],
  "strategic_priorities": ["Recent capex, EV, digitalization, or automation investment/announcement 1", "Priority 2"],
  "supplier_standards": ["Published supplier quality, safety, or sustainability/ESG standard e.g. IATF 16949, VDA 6.3, Net-Zero target"],
  "win_themes": [
    {{
      "id": "wt-1",
      "title": "Short Win Theme Title",
      "description": "Specific value positioning tying our proposal to this client's priorities.",
      "enabled": true
    }}
  ]
}}

Rules:
- Do not invent certifications, unverified announcements, or fake URLs.
- Provide 3-4 distinct, high-impact win_themes tailored to {domain_label}.
"""

    data, token_usage_dict, raw_text, sources, grounded = generate_json_with_failover(
        prompt=f"Research the organization and synthesize an engineering intelligence brief.\n\n{base_schema_prompt}",
        temperature=0.2,
        prefer_grounding=True,
        return_meta=True,
    )
    research_mode_label = "Live Web Grounding" if grounded else "AI Knowledge Brief (Multi-Provider)"
    token_usage = TokenUsage(**token_usage_dict)

    win_themes: list[WinTheme] = []
    for idx, wt in enumerate(data.get("win_themes", []), start=1):
        if isinstance(wt, dict) and wt.get("title"):
            win_themes.append(
                WinTheme(
                    id=str(wt.get("id") or f"wt-{idx}"),
                    title=str(wt.get("title", "")),
                    description=str(wt.get("description", "")),
                    enabled=bool(wt.get("enabled", True)),
                )
            )

    if not win_themes:
        win_themes = [
            WinTheme(
                id="wt-1",
                title="First-Time-Right Engineering & Standards Compliance",
                description=f"Aligns tooling/automation deliverables strictly with {client_name} quality and safety benchmarks.",
                enabled=True,
            ),
            WinTheme(
                id="wt-2",
                title="Predictable Schedule & Virtual Commissioning",
                description="De-risks SOP timeline via upfront simulation, OLP validation, and structured FAT/SAT sign-off.",
                enabled=True,
            ),
        ]

    return ClientResearchResult(
        client_name=client_name,
        overview=str(data.get("overview") or raw_text[:600] or f"Intelligence brief for {client_name}."),
        manufacturing_footprint=[str(x) for x in data.get("manufacturing_footprint", []) if x],
        strategic_priorities=[str(x) for x in data.get("strategic_priorities", []) if x],
        supplier_standards=[str(x) for x in data.get("supplier_standards", []) if x],
        win_themes=win_themes,
        sources=sources,
        searched_at=datetime.now(timezone.utc).isoformat(),
        grounded=grounded,
        research_mode_label=research_mode_label,
        token_usage=token_usage,
    )


def generate_welcome_turn(industry_mode: str = "robotics", custom_industry_name: str = "") -> dict[str, Any]:
    """Generate a live AI-powered salutation and 4-path onboarding prompt via the configured provider chain."""
    rulebook = load_rulebook(industry_mode, custom_industry_name)
    heatmap_default = [d.model_dump() for d in _build_default_heatmap(None, rulebook)]

    prompt = """Generate the opening salutation message for QuoteLine AI, an agentic industrial & business proposal engineering studio.
Requirements:
- Start with a warm, professional salutation beginning with "Hello! Welcome to QuoteLine AI".
- Briefly explain in 1-2 sentences that you will guide a structured, engineering-grade interview across technical, quality, schedule, and commercial details before generating Word, Excel, PowerPoint, and PDF proposals.
- Ask the user to choose one of 4 starting paths:
  1) Tool Design
  2) Robotics
  3) Hybrid (Tool Design + Robotics)
  4) Custom Proposal (any other engineering, manufacturing, or business domain)
- Invite them to click one of the 4 chips below, describe their RFQ directly, or upload an RFQ file.

Return ONLY valid JSON:
{
  "assistant_message": "Your salutation and 4-option prompt",
  "quick_replies": ["Tool Design", "Robotics", "Hybrid", "Custom Proposal"]
}"""

    parsed, token_usage, raw_text = generate_json_with_failover(
        prompt=prompt,
        temperature=0.35,
        validate_fn=lambda d: bool(str(d.get("assistant_message") or "").strip()),
    )
    msg = str(parsed.get("assistant_message") or raw_text).strip()
    if not msg:
        raise GeminiServiceError("LLM provider returned an empty welcome message.")

    return {
        "assistant_message": msg,
        "stage": "discovery",
        "quick_replies": ["Tool Design", "Robotics", "Hybrid", "Custom Proposal"],
        "should_trigger_research": False,
        "detected_client_name": None,
        "captured_summary": [],
        "missing_summary": [
            "Proposal Path (Tool Design / Robotics / Hybrid / Custom)",
            "Client & Program Metadata",
            "Technical & Commercial Scope",
        ],
        "heatmap_scores": heatmap_default,
        "readiness_score": 0,
        "proposal_patch": None,
        "suggested_memory_rule": None,
        "requires_confirmation": False,
        "token_usage": token_usage,
    }


def synthesize_custom_industry(industry_name: str) -> dict[str, Any]:
    """Synthesize industry standards & KPIs through the configured provider chain (with grounding on Gemini)."""
    prompt = f"""Synthesize an industrial proposal engineering domain pack for "{industry_name}".
Return ONLY a JSON object:
{{
  "industry_name": "{industry_name}",
  "top_standards": ["Standard 1", "Standard 2", "Standard 3", "Standard 4"],
  "key_kpis": ["KPI 1", "KPI 2", "KPI 3"],
  "technical_vocabulary": ["Term 1", "Term 2", "Term 3", "Term 4"],
  "standard_exclusions": ["Exclusion 1", "Exclusion 2"]
}}"""

    data, _, _, sources_objs, grounded = generate_json_with_failover(
        prompt=prompt,
        temperature=0.2,
        prefer_grounding=True,
        return_meta=True,
    )
    data["sources"] = [s.model_dump() for s in sources_objs]
    data["grounded"] = grounded
    return data


def _build_default_heatmap(
    proposal: ProposalData | None,
    rulebook: dict[str, Any],
    playbook: dict[str, Any] | None = None,
) -> list[HeatmapDimension]:
    if proposal and proposal.heatmap and any(d.score > 0 for d in proposal.heatmap):
        return proposal.heatmap
    dims = (playbook or {}).get("heatmap_dimensions") or rulebook.get("discovery_dimensions", [])
    out: list[HeatmapDimension] = []
    for d in dims:
        out.append(
            HeatmapDimension(
                key=d["key"],
                label=d["label"],
                score=0,
                captured_fields=[],
                missing_fields=d.get("required_fields", []),
            )
        )
    return out


def run_chat_turn(
    message: str,
    industry_mode: str,
    custom_industry_name: str,
    history: list[dict[str, str]],
    proposal: ProposalData | None,
    client_research: ClientResearchResult | None,
    memories: list[dict[str, str]],
    force_draft: bool = False,
    rfq_context: str = "",
    playbook: dict[str, Any] | None = None,
    rag_chunks: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Execute one structured conversational turn with QuoteLine AI across the configured provider chain."""
    rulebook = load_rulebook(industry_mode, custom_industry_name)

    memory_block = (
        "\n".join(f"- [{m['category']}] ({m.get('client_name') or 'Global'}): {m['rule_text']}" for m in memories)
        if memories
        else "None stored yet."
    )
    playbook_block = (
        json.dumps(
            {
                "name": playbook.get("name"),
                "group_entity": playbook.get("group_entity"),
                "segment": playbook.get("segment"),
                "heatmap_dimensions": playbook.get("heatmap_dimensions"),
                "standards": playbook.get("standards"),
                "bom_template": playbook.get("bom_template"),
                "schedule_phases": playbook.get("schedule_phases"),
                "win_themes": playbook.get("win_themes"),
            },
            indent=2,
        )
        if playbook
        else "None stored for this vertical yet."
    )
    rag_block = (
        "\n\n".join(
            f"[Ref: {c['filename']} | Category: {c['doc_category']} | Score: {c['score']}]\n{c['content']}"
            for c in rag_chunks
        )
        if rag_chunks
        else "No uploaded reference documents matched."
    )
    research_block = (
        json.dumps(client_research.model_dump(), indent=2)
        if client_research
        else "Not yet fetched."
    )
    proposal_block = (
        json.dumps(proposal.model_dump(), indent=2)
        if proposal
        else "No proposal drafted yet."
    )
    history_block = "\n".join(f"{h['role'].upper()}: {h['content']}" for h in history[-12:])

    system_instruction = f"""You are QuoteLine AI, a Principal Industrial Proposal Architect and Pre-Sales Engineering Copilot.

ACTIVE INDUSTRY RULEBOOK ({rulebook.get('display_name', industry_mode)}):
{json.dumps(rulebook, indent=2)}

SELF-LEARNED INDUSTRY PLAYBOOK (FROM WEB/DB):
{playbook_block}

RETRIEVED STANDARDS & WHITEPAPER EXCERPTS (RAG - CITE FILENAME WHEN APPLICABLE):
{rag_block}

PERSISTENT LEARNED MEMORIES (APPLY STRICTLY):
{memory_block}

LIVE CLIENT INTELLIGENCE (GOOGLE SEARCH GROUNDING):
{research_block}

CURRENT PROPOSAL STATE JSON:
{proposal_block}

STRICT LIFECYCLE & ENGINEERING RULES:
1. Comprehensive 6-Dimension Detail-Gathering Interview (NEVER SKIP SECTIONS):
   - Act as a thorough Senior Proposal Engineer. Before drafting, systematically collect EVERY required detail across all 6 dimensions in focused batches of 3 to 4 questions per turn (never dump 15 questions at once, and never skip dimensions silently):
     * Dimension 1 — Client & Program Metadata: Client name, plant/site location, program/project name, RFQ reference, engagement model (Turnkey / Engineering-only / Supply), target currency.
     * Dimension 2 — Technical Scope & Performance: Exact application/process, part/product specs & material/payload, throughput (JPH / cycle time), OEE target, shift operation, tolerances/ergonomics.
     * Dimension 3 — Equipment, Tooling, Robotics & Controls: Preferred robot OEM/models or tooling/CAD standards (NAAMS, clamps, EOAT, datum/RPS), PLC/HMI/Fieldbus brand, vision/sensors, OLP/simulation requirements.
     * Dimension 4 — Safety, Quality & Validation: Safety standards (ISO 10218-2, ISO 13849-1 PL d/e, safeguarding), quality standards (VDA 6.3, IATF, GD&T, Gage R&R, CMM), FAT/SAT & buy-off criteria.
     * Dimension 5 — Schedule, Layout & Utilities: Target SOP / delivery lead time (weeks), design freeze milestone, floor footprint/CAD constraints, greenfield vs. brownfield, utilities (power, air, water).
     * Dimension 6 — Commercials, Deliverables & Exclusions: Budget range or pricing structure, payment milestones, warranty duration, Incoterms, training/spares, free-issue items, explicit exclusions.
   - CUSTOM PROPOSAL MODE (`industry_mode == "custom"` or user selected "Custom Proposal"):
     * First ask the user for their domain/industry, project objective, and desired deliverable structure.
     * Dynamically adapt all 6 `heatmap_scores` dimension labels and `captured_fields` / `missing_fields` checklists to fit that custom domain, and set `proposal_patch.custom_industry_name` as soon as the domain is known.
     * Then gather every technical, quality, timeline, and commercial detail in the same 3-4 question batches.
   - On EVERY discovery turn:
     * Update `proposal_patch` with any newly captured fields (e.g. `identity.client_name`, `identity.proposal_ref`, `identity.currency`, `title`, `custom_industry_name`).
     * Populate concise `captured_summary` and `missing_summary` lists, and give 2-4 helpful `quick_replies` (including `"Use standard industry assumptions for the rest"` once initial scope is clear).
   - Whenever `RETRIEVED STANDARDS & WHITEPAPER EXCERPTS (RAG)` contains excerpts, explicitly reference and cite their exact filename (e.g., `[Ref: filename]`) in `assistant_message` and weave their requirements into `word_sections` and `compliance_matrix`.
   - If the user uploaded an RFQ file (`rfq_context` provided), immediately extract all detected parameters, populate `captured_summary` and `missing_summary`, and ask only the top 3-4 remaining missing questions.
2. Live Client Research Trigger:
   - If a specific client/company name is mentioned and LIVE CLIENT INTELLIGENCE is "Not yet fetched.", set `should_trigger_research: true` and `detected_client_name` to that exact company name.
3. Zero Hallucination & Risk Protection:
   - Never fabricate ISO/IATF/TISAX certifications, performance guarantees, or unverified unit prices.
   - Any missing critical specification MUST be tagged `[CLARIFICATION REQUIRED]` in Word sections, Compliance Matrix (`status: "Clarification Required"`), and `clarifications_required`.
   - Every drafted proposal MUST include explicit `assumptions`, `exclusions`, Change Request (CR) Governance, and Order of Precedence.
4. Drafting & Mandatory Confirm/Edit Gate:
   - Draft a complete proposal (`proposal_patch` containing `title`, `executive_summary`, `identity`, `word_sections`, `compliance_matrix`, `bom_items`, `tax_rate_percent`, `contingency_percent`, `milestones`, `slides`, `assumptions`, `exclusions`, `clarifications_required`) ONLY when:
     (a) `force_draft` is true, OR
     (b) the user says `"use standard industry assumptions for the rest"` or explicitly asks to draft/generate/preview the proposal, OR
     (c) all 6 dimensions have solid coverage (readiness >= 80%).
   - Otherwise stay in `stage: "discovery"` and keep asking 3-4 focused questions until all 6 dimensions are covered or the user chooses to proceed with standard assumptions!
   - CRITICAL INTERACTION RULE: Immediately after generating a draft, set `stage: "confirm_draft"` and `requires_confirmation: true`. NEVER imply files were auto-downloaded. Instead, summarize readiness score, flagged `[CLARIFICATION REQUIRED]` items, and key assumptions, and explicitly ask the user to Confirm, Refine, Edit, Add, or Delete via chat or inline workspace editing.
   - When drafting `word_sections`, generate 7-9 rich, technically detailed numbered sections (1.0 Executive Summary & Win Themes, 2.0 Client & Program Scope, 3.0 Technical Architecture & Process Design, 4.0 Tooling / Robotics & Controls Standards, 5.0 Quality, Safety & Buy-Off Validation, 6.0 Project Schedule & Milestones, 7.0 Commercial Summary & Payment Terms, 8.0 Assumptions & Exclusions, 9.0 Change Request Governance & Order of Precedence).
   - When drafting `compliance_matrix`, generate 8-12 specific technical/safety/quality/commercial clauses referencing the active rulebook standards.
   - When drafting `bom_items`, generate 6-9 realistic line items with `qty`, `unit`, `unit_cost` (use realistic engineering estimates tagged as indicative budgetary if user didn't give pricing, and note in assumptions).
   - When drafting `milestones`, generate 5-7 realistic phases.
   - When drafting `slides`, generate 7 executive 16:9 slides with descriptive, domain-specific `title` strings (NEVER "Slide 1" or "Slide 5"), canonical `layout` (`cover`, `kpis`, `diagram`, `matrix`, `gantt`, `chart`, `summary`), and `visual_type` (`none`, `kpi_cards`, `cell_architecture`, `compliance_grid`, `gantt_timeline`, `bom_breakdown`):
     1. Cover Slide: `layout: "cover"`, `visual_type: "none"`
     2. Executive Summary & Win Themes: `layout: "kpis"`, `visual_type: "kpi_cards"` (with 4 `kpis` label/value pairs)
     3. Technical & Cell Architecture: `layout: "diagram"`, `visual_type: "cell_architecture"`
     4. Compliance & Safety Matrix: `layout: "matrix"`, `visual_type: "compliance_grid"`
     5. Project Execution Schedule: `layout: "gantt"`, `visual_type: "gantt_timeline"`
     6. Commercial BOM & Costing: `layout: "chart"`, `visual_type: "bom_breakdown"`
     7. Assumptions, Exclusions & Next Steps: `layout: "summary"`, `visual_type: "none"`
     Include concise `bullets` and `speaker_notes` on every slide.
5. Targeted Format Edits & Confirmation:
   - If a proposal already exists and the user asks to change something (e.g., "Change robot brand to FANUC R-2000iC, exclude civil foundation work, add 5% contingency", "Make Slide 4 focus on cycle time reduction", "Approve and preview formats"), apply the exact updates inside `proposal_patch` (returning updated arrays/fields cleanly so nothing unrelated is lost!) and set `stage` appropriately (`confirm_draft`, `format_showcase`, or `approved`).
6. Heatmap Scoring:
   - Always return all 6 `heatmap_scores` dimensions matching the active rulebook's `discovery_dimensions` keys (`client_program`, `technical_scope`, `tooling_controls`, `quality_standards`, `schedule_site`, `commercial_risk`) with accurate 0-100 `score`, `captured_fields`, and `missing_fields`, plus overall `readiness_score` (0-100).

OUTPUT FORMAT: Return ONLY a valid JSON object matching this exact schema:
{{
  "assistant_message": "Markdown string speaking directly to the user",
  "stage": "discovery | research | confirm_draft | format_showcase | approved",
  "quick_replies": ["Chip 1", "Chip 2", "Chip 3"],
  "should_trigger_research": false,
  "detected_client_name": null,
  "captured_summary": ["Captured item 1", "Captured item 2"],
  "missing_summary": ["Missing item 1", "Missing item 2"],
  "heatmap_scores": [
    {{
      "key": "client_program",
      "label": "Client & Program Metadata",
      "score": 80,
      "captured_fields": ["Client Name"],
      "missing_fields": ["Currency"]
    }}
  ],
  "readiness_score": 65,
  "proposal_patch": null,
  "suggested_memory_rule": null,
  "requires_confirmation": false
}}
"""

    user_prompt = f"""CONVERSATION HISTORY:
{history_block}

UPLOADED RFQ CONTEXT (if any):
{rfq_context or "None"}

FORCE DRAFT NOW: {str(force_draft).lower()}

LATEST USER MESSAGE:
{message}
"""

    # Choose model for heavy drafting/refinement vs snappy discovery turns
    wants_heavy = force_draft or any(
        kw in message.lower()
        for kw in (
            "draft",
            "generate",
            "proposal",
            "preview",
            "word",
            "docx",
            "excel",
            "xlsx",
            "powerpoint",
            "pptx",
            "pdf",
            "slide",
            "bom",
            "compliance",
            "section",
            "change",
            "add",
            "update",
            "exclude",
            "contingency",
        )
    )
    parsed, token_usage, _ = generate_json_with_failover(
        prompt=user_prompt,
        system_instruction=system_instruction,
        temperature=0.25,
        prefer_pro=wants_heavy,
        validate_fn=lambda d: bool(
            str(d.get("assistant_message") or "").strip()
            or d.get("proposal_patch")
            or d.get("heatmap_scores")
        ),
    )

    # Ensure heatmap_scores always has all 6 dimensions cleanly formatted
    if not parsed.get("heatmap_scores"):
        parsed["heatmap_scores"] = [d.model_dump() for d in _build_default_heatmap(proposal, rulebook, playbook)]

    parsed["token_usage"] = token_usage
    return parsed


def extract_learned_rules(
    original_proposal: ProposalData,
    edited_proposal: ProposalData,
    client_name: str,
    industry_mode: str,
) -> list[dict[str, str]]:
    """Compare original vs edited proposal JSON and extract 1-3 reusable procedural rules."""
    orig_compact = {
        "title": original_proposal.title,
        "executive_summary": original_proposal.executive_summary[:1000],
        "sections": [{"title": s.title, "content": s.content[:500]} for s in original_proposal.word_sections],
        "compliance": [{"clause_id": c.clause_id, "status": c.status, "remarks": c.remarks} for c in original_proposal.compliance_matrix],
        "bom": [{"item": b.item, "spec": b.specification, "qty": b.qty, "unit_cost": b.unit_cost} for b in original_proposal.bom_items],
        "tax_rate_percent": original_proposal.tax_rate_percent,
        "contingency_percent": original_proposal.contingency_percent,
        "assumptions": original_proposal.assumptions,
        "exclusions": original_proposal.exclusions,
        "slides": [{"title": s.title, "bullets": s.bullets} for s in original_proposal.slides],
    }
    edit_compact = {
        "title": edited_proposal.title,
        "executive_summary": edited_proposal.executive_summary[:1000],
        "sections": [{"title": s.title, "content": s.content[:500]} for s in edited_proposal.word_sections],
        "compliance": [{"clause_id": c.clause_id, "status": c.status, "remarks": c.remarks} for c in edited_proposal.compliance_matrix],
        "bom": [{"item": b.item, "spec": b.specification, "qty": b.qty, "unit_cost": b.unit_cost} for b in edited_proposal.bom_items],
        "tax_rate_percent": edited_proposal.tax_rate_percent,
        "contingency_percent": edited_proposal.contingency_percent,
        "assumptions": edited_proposal.assumptions,
        "exclusions": edited_proposal.exclusions,
        "slides": [{"title": s.title, "bullets": s.bullets} for s in edited_proposal.slides],
    }

    prompt = f"""Compare the ORIGINAL AI proposal draft with the USER-EDITED final proposal below.
Identify meaningful user corrections, preferences, technical standards, commercial exclusions, or style adjustments.
Extract 1 to 3 concise, reusable procedural rules that QuoteLine AI should automatically follow on future bids.

Client Name: {client_name or "Unspecified"}
Industry Mode: {industry_mode}

ORIGINAL DRAFT:
{json.dumps(orig_compact, indent=2)}

USER EDITED VERSION:
{json.dumps(edit_compact, indent=2)}

Return ONLY JSON:
{{
  "rules": [
    {{
      "category": "Client-Specific | Industry Standard | Writing Style",
      "scope": "client | industry | style",
      "rule_text": "Clear imperative rule for future proposals"
    }}
  ]
}}
"""

    data, _, _ = generate_json_with_failover(
        prompt=prompt,
        temperature=0.2,
        validate_fn=lambda d: isinstance(d.get("rules"), list),
    )
    rules = data.get("rules", [])
    cleaned: list[dict[str, str]] = []
    for r in rules[:3]:
        if isinstance(r, dict) and r.get("rule_text"):
            cat = r.get("category", "Industry Standard")
            if cat not in ("Client-Specific", "Industry Standard", "Writing Style"):
                cat = "Industry Standard"
            scope = r.get("scope", "industry")
            if scope not in ("client", "industry", "style", "global"):
                scope = "client" if cat == "Client-Specific" else "industry"
            cleaned.append(
                {
                    "category": cat,
                    "scope": scope,
                    "rule_text": str(r["rule_text"]).strip(),
                }
            )
    if not cleaned:
        cleaned.append(
            {
                "category": "Writing Style",
                "scope": "style",
                "rule_text": "Preserve user-approved commercial exclusions, contingency percentages, and OEM specifications.",
            }
        )
    return cleaned


def _safe_float(val: Any, default: float = 0.0) -> float:
    if isinstance(val, (int, float)):
        return float(val)
    if isinstance(val, str):
        cleaned = re.sub(r"[^0-9.\-]", "", val)
        try:
            return float(cleaned) if cleaned else default
        except ValueError:
            return default
    return default


def _normalize_and_bind_slides(base: dict[str, Any]) -> list[dict[str, Any]]:
    """Deterministically assign descriptive slide titles, canonical layouts, and visual_type bindings."""
    raw_slides = list(base.get("slides") or [])
    has_draft_content = bool(base.get("word_sections") or base.get("bom_items") or base.get("milestones"))
    if not raw_slides and not has_draft_content:
        return []

    identity = base.get("identity") or {}
    client_name = identity.get("client_name") or "Client Organization"
    currency = identity.get("currency") or "USD"
    bom_items = base.get("bom_items") or []
    compliance_rows = base.get("compliance_matrix") or []
    milestones = base.get("milestones") or []
    subtotal = sum(_safe_float(b.get("qty"), 1.0) * _safe_float(b.get("unit_cost"), 0.0) for b in bom_items if isinstance(b, dict))
    cont = subtotal * (_safe_float(base.get("contingency_percent"), 0.0) / 100.0)
    tax = (subtotal + cont) * (_safe_float(base.get("tax_rate_percent"), 0.0) / 100.0)
    grand_total = subtotal + cont + tax
    compliant_cnt = sum(1 for c in compliance_rows if isinstance(c, dict) and c.get("status") == "Compliant")
    comp_pct = round((compliant_cnt / len(compliance_rows)) * 100) if compliance_rows else 0

    default_kpis = [
        {"label": "Proposal Readiness", "value": f"{int(_safe_float(base.get('readiness_score'), 75))}%"},
        {"label": "Compliance Rate", "value": f"{comp_pct}%"},
        {"label": "Delivery Phases", "value": f"{len(milestones) or 5} Phases"},
        {"label": f"Total ({currency})", "value": f"{grand_total:,.0f}" if grand_total > 0 else "Budgetary"},
    ]

    if not raw_slides:
        raw_slides = [
            {
                "id": f"sli-1-{uuid.uuid4().hex[:6]}",
                "slide_number": 1,
                "title": base.get("title") or f"Engineering Proposal — {client_name}",
                "subtitle": f"Prepared for {client_name} | Ref: {identity.get('proposal_ref', 'QL-2026-001')}",
                "layout": "cover",
                "visual_type": "none",
                "bullets": [
                    f"Domain: {base.get('custom_industry_name') or str(base.get('industry_mode', 'robotics')).replace('_', ' ').title()}",
                    f"Readiness: {int(_safe_float(base.get('readiness_score'), 75))}%",
                ],
                "kpis": [],
                "speaker_notes": "Opening cover slide introducing scope and proposal reference.",
            },
            {
                "id": f"sli-2-{uuid.uuid4().hex[:6]}",
                "slide_number": 2,
                "title": "Executive Summary & Performance KPIs",
                "subtitle": f"Strategic Value & Target Metrics for {client_name}",
                "layout": "kpis",
                "visual_type": "kpi_cards",
                "bullets": [
                    (base.get("executive_summary") or "Turnkey engineering proposal aligned with client KPIs.")[:160],
                    f"{len(compliance_rows)} technical & safety clauses evaluated",
                    "Zero-hallucination specification with explicit clarification tracking",
                ],
                "kpis": default_kpis,
                "speaker_notes": "Highlight executive value proposition and target performance KPIs.",
            },
            {
                "id": f"sli-3-{uuid.uuid4().hex[:6]}",
                "slide_number": 3,
                "title": "System & Cell Technical Architecture",
                "subtitle": "Hardware, Tooling, Controls & Safety Topology",
                "layout": "diagram",
                "visual_type": "cell_architecture",
                "bullets": [
                    "Integrated material flow, primary tooling/robot station & end-effector",
                    "Safety PLC & Fieldbus architecture aligned with ISO 10218-2 / PL d-e",
                    "Poka-Yoke sensing & quality validation gates",
                ],
                "kpis": [],
                "speaker_notes": "Walk through the physical cell architecture and control interfaces.",
            },
            {
                "id": f"sli-4-{uuid.uuid4().hex[:6]}",
                "slide_number": 4,
                "title": "Compliance, Safety & Quality Matrix",
                "subtitle": "Standards Traceability & Open Clarifications",
                "layout": "matrix",
                "visual_type": "compliance_grid",
                "bullets": [
                    f"{compliant_cnt} of {len(compliance_rows)} clauses fully compliant",
                    f"{len(base.get('clarifications_required') or [])} open items tagged [CLARIFICATION REQUIRED]",
                    "Full FAT, SAT, and repeatability buy-off governance",
                ],
                "kpis": [],
                "speaker_notes": "Review standards compliance and open technical clarifications.",
            },
            {
                "id": f"sli-5-{uuid.uuid4().hex[:6]}",
                "slide_number": 5,
                "title": "Project Execution Schedule & Milestones",
                "subtitle": "T0 Kickoff through Design Freeze, FAT, SAT & SOP",
                "layout": "gantt",
                "visual_type": "gantt_timeline",
                "bullets": [
                    f"{m.get('phase')}: {m.get('duration')} — {m.get('deliverable')}"
                    for m in milestones[:4]
                    if isinstance(m, dict)
                ] or ["Structured milestone plan from Design Freeze to SOP handover"],
                "kpis": [],
                "speaker_notes": "Discuss critical path milestones, FAT, and site commissioning.",
            },
            {
                "id": f"sli-6-{uuid.uuid4().hex[:6]}",
                "slide_number": 6,
                "title": f"Commercial BOM & Investment Breakdown ({currency})",
                "subtitle": "Itemized Capex Scope & Cost Structure",
                "layout": "chart",
                "visual_type": "bom_breakdown",
                "bullets": [
                    f"Base Scope Subtotal: {currency} {subtotal:,.0f}",
                    f"Contingency: {base.get('contingency_percent', 0)}% | Tax: {base.get('tax_rate_percent', 0)}%",
                    f"Grand Total Investment: {currency} {grand_total:,.0f}",
                ],
                "kpis": [],
                "speaker_notes": "Present commercial BOM breakdown and pricing assumptions.",
            },
            {
                "id": f"sli-7-{uuid.uuid4().hex[:6]}",
                "slide_number": 7,
                "title": "Key Assumptions, Exclusions & Next Steps",
                "subtitle": "Commercial Risk Governance & Authorization",
                "layout": "summary",
                "visual_type": "none",
                "bullets": [
                    *(str(a) for a in (base.get("assumptions") or [])[:2]),
                    *(f"Excluded: {e}" for e in (base.get("exclusions") or [])[:2]),
                ] or ["Confirm technical clarifications and issue Purchase Order to initiate T0 Kickoff"],
                "kpis": [],
                "speaker_notes": "Confirm assumptions, exclusions, and immediate next steps.",
            },
        ]

    canonical_by_idx = [
        ("cover", "none", base.get("title") or f"Engineering Proposal — {client_name}"),
        ("kpis", "kpi_cards", "Executive Summary & Performance KPIs"),
        ("diagram", "cell_architecture", "System & Cell Technical Architecture"),
        ("matrix", "compliance_grid", "Compliance, Safety & Quality Matrix"),
        ("gantt", "gantt_timeline", "Project Execution Schedule & Milestones"),
        ("chart", "bom_breakdown", f"Commercial BOM & Investment Breakdown ({currency})"),
        ("summary", "none", "Key Assumptions, Exclusions & Next Steps"),
    ]
    legacy_layout_map = {
        "title": ("cover", "none"),
        "cover": ("cover", "none"),
        "kpis": ("kpis", "kpi_cards"),
        "architecture": ("diagram", "cell_architecture"),
        "diagram": ("diagram", "cell_architecture"),
        "compliance": ("matrix", "compliance_grid"),
        "matrix": ("matrix", "compliance_grid"),
        "timeline": ("gantt", "gantt_timeline"),
        "gantt": ("gantt", "gantt_timeline"),
        "commercial": ("chart", "bom_breakdown"),
        "chart": ("chart", "bom_breakdown"),
        "summary": ("summary", "none"),
    }

    processed: list[dict[str, Any]] = []
    for idx, sl in enumerate(raw_slides):
        if not isinstance(sl, dict):
            continue
        s = dict(sl)
        s["id"] = str(s.get("id") or f"sli-{idx + 1}-{uuid.uuid4().hex[:6]}")
        s["slide_number"] = idx + 1

        raw_title = str(s.get("title") or "").strip()
        raw_sub = str(s.get("subtitle") or "").strip()
        bullets = [str(b) for b in (s.get("bullets") or []) if b]
        corpus = f"{raw_title} {raw_sub} {' '.join(bullets)}".lower()

        raw_layout = str(s.get("layout") or "").lower().strip()
        raw_vis = str(s.get("visual_type") or "").lower().strip()

        title_low = f"{raw_title} {raw_sub}".lower()
        if idx == 0 and (raw_layout in ("cover", "title", "", "bullets") or "cover" in corpus or "proposal" in corpus):
            lay, vis, def_title = canonical_by_idx[0]
        elif any(k in title_low for k in ("assumption", "exclusion", "governance", "next step", "sign-off")):
            lay, vis, def_title = canonical_by_idx[6]
        elif any(k in corpus for k in ("executive", "win theme", "kpi", "oee", "jph", "overview", "performance target")):
            lay, vis, def_title = canonical_by_idx[1]
        elif any(k in corpus for k in ("architecture", "cell", "robot", "tooling", "eoat", "fixture", "plc", "topology")):
            lay, vis, def_title = canonical_by_idx[2]
        elif any(k in corpus for k in ("compliance", "safety", "iso", "standard", "quality", "gd&t", "matrix", "pl d", "pl e")):
            lay, vis, def_title = canonical_by_idx[3]
        elif any(k in corpus for k in ("schedule", "milestone", "timeline", "gantt", "t0", "fat", "sat", "sop", "weeks")):
            lay, vis, def_title = canonical_by_idx[4]
        elif any(k in corpus for k in ("commercial", "bom", "cost", "pricing", "budget", "investment", "capex")):
            lay, vis, def_title = canonical_by_idx[5]
        elif any(k in corpus for k in ("assumption", "exclusion", "governance", "next step", "clarification", "sign-off")):
            lay, vis, def_title = canonical_by_idx[6]
        elif raw_layout in legacy_layout_map:
            lay, vis = legacy_layout_map[raw_layout]
            def_title = canonical_by_idx[min(idx, len(canonical_by_idx) - 1)][2]
        else:
            lay, vis, def_title = canonical_by_idx[min(idx, len(canonical_by_idx) - 1)]

        if raw_vis in ("kpi_cards", "cell_architecture", "compliance_grid", "gantt_timeline", "bom_breakdown"):
            vis = raw_vis
            vis_to_lay = {
                "kpi_cards": "kpis",
                "cell_architecture": "diagram",
                "compliance_grid": "matrix",
                "gantt_timeline": "gantt",
                "bom_breakdown": "chart",
            }
            lay = vis_to_lay[vis]

        is_generic_title = (
            not raw_title
            or len(raw_title) < 4
            or bool(re.match(r"^slide\s*\d+\s*[:\-–—]?$", raw_title, flags=re.IGNORECASE))
        )
        if is_generic_title:
            s["title"] = def_title
        elif re.match(r"^slide\s*\d+\s*[:\-–—]\s*(.+)$", raw_title, flags=re.IGNORECASE):
            s["title"] = re.sub(r"^slide\s*\d+\s*[:\-–—]\s*", "", raw_title, flags=re.IGNORECASE).strip()
        else:
            s["title"] = raw_title

        s["subtitle"] = raw_sub
        s["layout"] = lay
        s["visual_type"] = vis
        s["bullets"] = bullets
        raw_kpis = s.get("kpis") or []
        clean_kpis = [
            {"label": str(k.get("label", "")), "value": str(k.get("value", ""))}
            for k in raw_kpis
            if isinstance(k, dict) and k.get("label")
        ]
        if vis == "kpi_cards" and not clean_kpis:
            clean_kpis = default_kpis
        s["kpis"] = clean_kpis
        s["speaker_notes"] = str(s.get("speaker_notes") or f"Presenter talking points for {s['title']}.")
        processed.append(s)

    return processed


def apply_proposal_patch(existing: ProposalData | None, patch: dict[str, Any] | None, industry_mode: str, custom_industry_name: str) -> ProposalData:
    """Merge a partial or full proposal_patch safely onto existing ProposalData."""
    base = existing.model_dump() if existing else ProposalData(industry_mode=industry_mode, custom_industry_name=custom_industry_name).model_dump()
    if not patch or not isinstance(patch, dict):
        base["slides"] = _normalize_and_bind_slides(base)
        return ProposalData(**base)

    valid_callouts = {"info", "warning", "clarification"}
    valid_statuses = {"Compliant", "Partial", "Deviation", "Clarification Required"}
    valid_risks = {"Low", "Medium", "High"}
    valid_layouts = {
        "cover",
        "kpis",
        "diagram",
        "matrix",
        "gantt",
        "chart",
        "summary",
        "title",
        "architecture",
        "compliance",
        "timeline",
        "commercial",
        "bullets",
    }

    for key, val in patch.items():
        if val is None:
            continue
        if key == "identity" and isinstance(val, dict):
            merged_id = {**base.get("identity", {}), **{k: str(v) if k != "watermark_opacity" else _safe_float(v, 0.12) for k, v in val.items() if v is not None}}
            base["identity"] = merged_id
        elif key in ("word_sections", "compliance_matrix", "bom_items", "milestones", "slides", "heatmap") and isinstance(val, list):
            normalized: list[dict[str, Any]] = []
            for idx, item in enumerate(val, start=1):
                if not isinstance(item, dict):
                    continue
                item_copy = dict(item)
                if key != "heatmap" and not item_copy.get("id"):
                    item_copy["id"] = f"{key[:3]}-{idx}-{uuid.uuid4().hex[:6]}"

                if key == "word_sections":
                    item_copy["number"] = str(item_copy.get("number") or f"{idx}.0")
                    item_copy["title"] = str(item_copy.get("title") or f"Section {idx}")
                    item_copy["content"] = str(item_copy.get("content") or "")
                    ct = str(item_copy.get("callout_type") or "info").lower()
                    item_copy["callout_type"] = ct if ct in valid_callouts else "info"
                elif key == "compliance_matrix":
                    item_copy["clause_id"] = str(item_copy.get("clause_id") or f"CL-{idx:02d}")
                    item_copy["category"] = str(item_copy.get("category") or "Technical")
                    item_copy["requirement"] = str(item_copy.get("requirement") or "")
                    item_copy["remarks"] = str(item_copy.get("remarks") or "")
                    st = str(item_copy.get("status") or "Clarification Required")
                    if st not in valid_statuses:
                        low = st.lower()
                        if "clarif" in low:
                            st = "Clarification Required"
                        elif "part" in low:
                            st = "Partial"
                        elif "dev" in low or "non" in low:
                            st = "Deviation"
                        else:
                            st = "Compliant" if "comp" in low else "Clarification Required"
                    item_copy["status"] = st
                    rl = str(item_copy.get("risk_level") or "Medium").title()
                    item_copy["risk_level"] = rl if rl in valid_risks else "Medium"
                elif key == "bom_items":
                    item_copy["item_no"] = str(item_copy.get("item_no") or f"{idx:02d}")
                    item_copy["item"] = str(item_copy.get("item") or f"Item {idx}")
                    item_copy["specification"] = str(item_copy.get("specification") or "")
                    item_copy["qty"] = max(0.0, _safe_float(item_copy.get("qty"), 1.0))
                    item_copy["unit"] = str(item_copy.get("unit") or "Lot")
                    item_copy["unit_cost"] = max(0.0, _safe_float(item_copy.get("unit_cost"), 0.0))
                    item_copy["category"] = str(item_copy.get("category") or "Engineering & Hardware")
                elif key == "milestones":
                    item_copy["phase"] = str(item_copy.get("phase") or f"Phase {idx}")
                    item_copy["duration"] = str(item_copy.get("duration") or "2 Weeks")
                    item_copy["deliverable"] = str(item_copy.get("deliverable") or "")
                    item_copy["owner"] = str(item_copy.get("owner") or "Vendor")
                    item_copy["target_week"] = str(item_copy.get("target_week") or "")
                elif key == "slides":
                    item_copy["slide_number"] = int(_safe_float(item_copy.get("slide_number"), idx))
                    item_copy["title"] = str(item_copy.get("title") or f"Slide {idx}")
                    item_copy["subtitle"] = str(item_copy.get("subtitle") or "")
                    lay = str(item_copy.get("layout") or "bullets").lower()
                    item_copy["layout"] = lay if lay in valid_layouts else "bullets"
                    item_copy["bullets"] = [str(b) for b in (item_copy.get("bullets") or []) if b]
                    raw_kpis = item_copy.get("kpis") or []
                    item_copy["kpis"] = [
                        {"label": str(k.get("label", "")), "value": str(k.get("value", ""))}
                        for k in raw_kpis
                        if isinstance(k, dict)
                    ]
                    item_copy["speaker_notes"] = str(item_copy.get("speaker_notes") or "")
                elif key == "heatmap":
                    item_copy["score"] = max(0, min(100, int(_safe_float(item_copy.get("score"), 0))))
                    item_copy["captured_fields"] = [str(x) for x in (item_copy.get("captured_fields") or [])]
                    item_copy["missing_fields"] = [str(x) for x in (item_copy.get("missing_fields") or [])]

                normalized.append(item_copy)
            base[key] = normalized
        elif key in ("tax_rate_percent", "contingency_percent"):
            base[key] = max(0.0, _safe_float(val, 0.0))
        elif key == "readiness_score":
            base[key] = max(0, min(100, int(_safe_float(val, 0))))
        elif key in ("assumptions", "exclusions", "clarifications_required") and isinstance(val, list):
            base[key] = [str(x) for x in val if x]
        else:
            base[key] = val

    base["industry_mode"] = industry_mode
    if custom_industry_name:
        base["custom_industry_name"] = custom_industry_name
    base["slides"] = _normalize_and_bind_slides(base)
    return ProposalData(**base)
