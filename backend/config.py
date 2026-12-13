"""Application configuration loaded strictly from backend/.env and os.environ."""

from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
RULEBOOKS_DIR = BASE_DIR / "rulebooks"

# Load backend/.env strictly per security policy without overriding explicit process env vars
_backend_env = BASE_DIR / ".env"
if _backend_env.exists():
    load_dotenv(dotenv_path=_backend_env, override=False)


class Settings:
    """Central runtime configuration for QuoteLine AI backend."""

    @property
    def gemini_api_key(self) -> str:
        return os.environ.get("GEMINI_API_KEY", "").strip()

    @property
    def gemini_model(self) -> str:
        return os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"

    @property
    def gemini_pro_model(self) -> str:
        return os.environ.get("GEMINI_PRO_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"

    @property
    def llm_provider(self) -> str:
        """Primary LLM routing mode: auto_failover | omniroute | gemini."""
        val = os.environ.get("LLM_PROVIDER", "auto_failover").strip().lower()
        if val in ("auto_failover", "omniroute", "gemini"):
            return val
        return "auto_failover"

    @property
    def llm_failover_chain(self) -> list[str]:
        """Ordered failover chain of provider names."""
        raw = os.environ.get("LLM_FAILOVER_CHAIN", "nvidia,openrouter,groq,gemini")
        chain = [p.strip().lower() for p in raw.split(",") if p.strip()]
        return chain or ["nvidia", "openrouter", "groq", "gemini"]

    @property
    def llm_timeout_seconds(self) -> float:
        try:
            val = float(os.environ.get("LLM_TIMEOUT_SECONDS", "90") or 90)
            return val if val > 0 else 90.0
        except ValueError:
            return 90.0

    @property
    def nvidia_api_key(self) -> str:
        return os.environ.get("NVIDIA_API_KEY", "").strip()

    @property
    def nvidia_model(self) -> str:
        return (
            os.environ.get("NVIDIA_MODEL", "nvidia/nemotron-3.5-lightning-30b-a3b").strip()
            or "nvidia/nemotron-3.5-lightning-30b-a3b"
        )

    @property
    def nvidia_base_url(self) -> str:
        return os.environ.get("NVIDIA_BASE_URL", "https://integrate.api.nvidia.com/v1").strip() or "https://integrate.api.nvidia.com/v1"

    @property
    def openrouter_api_key(self) -> str:
        return os.environ.get("OPENROUTER_API_KEY", "").strip()

    @property
    def openrouter_model(self) -> str:
        return os.environ.get("OPENROUTER_MODEL", "openrouter/free").strip() or "openrouter/free"

    @property
    def openrouter_base_url(self) -> str:
        return os.environ.get("OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1").strip() or "https://openrouter.ai/api/v1"

    @property
    def groq_api_key(self) -> str:
        return os.environ.get("GROQ_API_KEY", "").strip()

    @property
    def groq_model(self) -> str:
        return os.environ.get("GROQ_MODEL", "openai/gpt-oss-120b").strip() or "openai/gpt-oss-120b"

    @property
    def groq_base_url(self) -> str:
        return os.environ.get("GROQ_BASE_URL", "https://api.groq.com/openai/v1").strip() or "https://api.groq.com/openai/v1"

    @property
    def omniroute_base_url(self) -> str:
        return os.environ.get("OMNIROUTE_BASE_URL", "http://localhost:20128/v1").strip() or "http://localhost:20128/v1"

    @property
    def omniroute_api_key(self) -> str:
        return os.environ.get("OMNIROUTE_API_KEY", "").strip()

    @property
    def omniroute_model(self) -> str:
        return (
            os.environ.get("OMNIROUTE_MODEL", "").strip()
            or self.gemini_model
        )

    @property
    def configured_providers(self) -> list[str]:
        """Return names of configured providers in priority order (never exposes API keys)."""
        key_map = {
            "nvidia": bool(self.nvidia_api_key),
            "openrouter": bool(self.openrouter_api_key),
            "groq": bool(self.groq_api_key),
            "gemini": bool(self.gemini_api_key),
        }
        configured: list[str] = []
        omni_configured = (
            self.llm_provider == "omniroute"
            or bool(os.environ.get("OMNIROUTE_BASE_URL", "").strip())
            or bool(self.omniroute_api_key)
        )
        if self.llm_provider == "omniroute":
            if omni_configured:
                configured.append("omniroute")
            for p in self.llm_failover_chain:
                if key_map.get(p) and p not in configured:
                    configured.append(p)
            return configured

        if self.llm_provider == "gemini":
            if key_map["gemini"]:
                configured.append("gemini")
            return configured

        for p in self.llm_failover_chain:
            if p == "omniroute" and omni_configured and "omniroute" not in configured:
                configured.append("omniroute")
            elif key_map.get(p) and p not in configured:
                configured.append(p)
        for p, ok in key_map.items():
            if ok and p not in configured:
                configured.append(p)
        if omni_configured and "omniroute" not in configured:
            configured.append("omniroute")
        return configured

    @property
    def active_primary_model(self) -> str:
        mode = self.llm_provider
        if mode == "omniroute":
            return self.omniroute_model
        if mode == "gemini":
            return self.gemini_model
        model_map = {
            "nvidia": self.nvidia_model if self.nvidia_api_key else "",
            "openrouter": self.openrouter_model if self.openrouter_api_key else "",
            "groq": self.groq_model if self.groq_api_key else "",
            "gemini": self.gemini_model if self.gemini_api_key else "",
        }
        for p in self.llm_failover_chain:
            if model_map.get(p):
                return model_map[p]
        return self.gemini_model

    @property
    def database_url(self) -> str:
        default_db = f"sqlite:///{(BASE_DIR / 'quoteline.db').as_posix()}"
        url = os.environ.get("DATABASE_URL", default_db).strip() or default_db
        # Normalize Render postgres:// URLs for SQLAlchemy 2.x
        if url.startswith("postgres://"):
            url = url.replace("postgres://", "postgresql://", 1)
        return url

    @property
    def allowed_origins(self) -> list[str]:
        raw = os.environ.get(
            "ALLOWED_ORIGINS",
            "http://localhost:3000,http://127.0.0.1:3000",
        )
        origins = [
            "*" if o.strip() == "*" else o.strip().rstrip("/")
            for o in raw.split(",")
            if o.strip()
        ]
        return origins or ["http://localhost:3000"]

    @property
    def ai_provider_mode(self) -> str:
        """Hook for future enterprise org-boundary LLM gateway routing."""
        return os.environ.get("AI_PROVIDER_MODE", "google_genai").strip() or "google_genai"


settings = Settings()
