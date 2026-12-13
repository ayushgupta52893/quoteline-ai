"""Scoped procedural memory CRUD, edit-feedback rule extraction, and retrieval."""

from __future__ import annotations

import json
import re
from typing import Any

from sqlalchemy import or_
from sqlalchemy.orm import Session

from database import MemoryRule
from schemas import MemoryCreateRequest, MemoryUpdateRequest
from services.gemini_service import generate_json_with_failover


def list_memories(
    db: Session,
    client_name: str = "",
    industry_mode: str = "",
    category: str = "",
    industry_slug: str = "",
) -> list[MemoryRule]:
    query = db.query(MemoryRule)
    if client_name:
        query = query.filter(
            or_(
                MemoryRule.client_name.ilike(f"%{client_name.strip()}%"),
                MemoryRule.scope != "client",
            )
        )
    if industry_mode:
        query = query.filter(
            or_(
                MemoryRule.industry_mode == industry_mode,
                MemoryRule.industry_mode == "",
            )
        )
    if industry_slug:
        query = query.filter(
            or_(
                MemoryRule.industry_slug == industry_slug,
                MemoryRule.industry_slug == "",
            )
        )
    if category:
        query = query.filter(MemoryRule.category == category)
    return query.order_by(MemoryRule.created_at.desc()).all()


def get_relevant_memories(
    db: Session,
    client_name: str,
    industry_mode: str,
    industry_slug: str = "",
    limit: int = 20,
    increment_applied: bool = False,
) -> list[MemoryRule]:
    """Retrieve rules matching the active client, industry, slug, or global style rules."""
    all_rules = db.query(MemoryRule).order_by(MemoryRule.created_at.desc()).all()
    client_norm = client_name.strip().lower()
    slug_norm = industry_slug.strip().lower()
    matched: list[MemoryRule] = []
    for rule in all_rules:
        r_slug = (rule.industry_slug or "").strip().lower()
        if rule.category == "Client-Specific":
            if client_norm and rule.client_name.strip().lower() == client_norm:
                matched.append(rule)
        elif rule.category == "Industry Standard":
            slug_match = bool(slug_norm and r_slug and r_slug == slug_norm)
            mode_match = not rule.industry_mode or rule.industry_mode == industry_mode or industry_mode == "hybrid"
            if slug_match or (not r_slug and mode_match):
                matched.append(rule)
        else:
            if not rule.client_name or (client_norm and rule.client_name.strip().lower() == client_norm):
                matched.append(rule)
        if len(matched) >= limit:
            break

    if increment_applied and matched:
        for rule in matched:
            rule.times_applied = int(rule.times_applied or 0) + 1
        db.commit()

    return matched


def create_memory(db: Session, payload: MemoryCreateRequest) -> MemoryRule:
    rule = MemoryRule(
        scope=payload.scope,
        category=payload.category,
        client_name=payload.client_name.strip(),
        industry_mode=payload.industry_mode.strip(),
        industry_slug=payload.industry_slug.strip(),
        rule_text=payload.rule_text.strip(),
        source=payload.source,
        source_type=payload.source_type,
        confidence=float(payload.confidence or 1.0),
        times_applied=0,
    )
    db.add(rule)
    db.commit()
    db.refresh(rule)
    return rule


def update_memory(db: Session, memory_id: str, payload: MemoryUpdateRequest) -> MemoryRule | None:
    rule = db.query(MemoryRule).filter(MemoryRule.id == memory_id).first()
    if not rule:
        return None
    if payload.category is not None:
        rule.category = payload.category
    if payload.rule_text is not None:
        rule.rule_text = payload.rule_text.strip()
    if payload.client_name is not None:
        rule.client_name = payload.client_name.strip()
    if payload.industry_mode is not None:
        rule.industry_mode = payload.industry_mode.strip()
    if payload.industry_slug is not None:
        rule.industry_slug = payload.industry_slug.strip()
    db.commit()
    db.refresh(rule)
    return rule


def delete_memory(db: Session, memory_id: str) -> bool:
    rule = db.query(MemoryRule).filter(MemoryRule.id == memory_id).first()
    if not rule:
        return False
    db.delete(rule)
    db.commit()
    return True


def _normalize_rule_key(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]", "", text.lower())).strip()


def extract_and_save_feedback_rules(
    db: Session,
    original_text: str,
    edited_text: str,
    industry_slug: str = "",
    section_name: str = "",
) -> dict[str, Any]:
    """Extract 1-3 anonymized, generalized rules from a user preview edit and persist deduplicated rules."""
    prompt = f"""Compare the ORIGINAL proposal section/item with the USER-EDITED version below.
Extract 1 to 3 concise, generalized, reusable engineering or commercial rules for future proposals.

CRITICAL PRIVACY & ZERO-LEAKAGE RULES:
- Strictly STRIP any client/company names, plant names, confidential prices, monetary amounts, or NDA identifiers.
- Express each rule as a reusable engineering, compliance, formatting, or commercial standard.

Industry Slug: {industry_slug or "general"}
Section Name: {section_name or "Proposal Section"}

ORIGINAL TEXT:
{original_text[:4000]}

EDITED TEXT:
{edited_text[:4000]}

Return ONLY valid JSON:
{{
  "rules": [
    {{
      "category": "Industry Standard | Writing Style",
      "rule_text": "Generalized imperative rule with zero client names or confidential numbers",
      "confidence": 0.9
    }}
  ]
}}"""

    data, token_usage, _ = generate_json_with_failover(
        prompt=prompt,
        temperature=0.2,
        validate_fn=lambda d: isinstance(d.get("rules"), list),
    )

    existing_keys = {_normalize_rule_key(r.rule_text) for r in db.query(MemoryRule).all()}
    saved: list[MemoryRule] = []
    skipped_duplicates = 0

    for item in (data.get("rules") or [])[:3]:
        if not isinstance(item, dict) or not item.get("rule_text"):
            continue
        rule_text = str(item["rule_text"]).strip()
        norm_key = _normalize_rule_key(rule_text)
        if not norm_key or norm_key in existing_keys:
            skipped_duplicates += 1
            continue
        existing_keys.add(norm_key)
        cat = item.get("category", "Industry Standard")
        if cat not in ("Industry Standard", "Writing Style"):
            cat = "Industry Standard"
        conf = float(item.get("confidence", 0.9) or 0.9)
        created = create_memory(
            db,
            MemoryCreateRequest(
                category=cat,  # type: ignore[arg-type]
                scope="industry" if cat == "Industry Standard" else "style",
                client_name="",
                industry_mode=industry_slug if industry_slug in ("tool_design", "robotics", "hybrid") else "",
                industry_slug=industry_slug,
                rule_text=rule_text,
                source="edit_feedback",
                source_type="edit_feedback",
                confidence=max(0.1, min(1.0, conf)),
            ),
        )
        saved.append(created)

    return {
        "learned_count": len(saved),
        "skipped_duplicates": skipped_duplicates,
        "rules": saved,
        "token_usage": token_usage,
    }
