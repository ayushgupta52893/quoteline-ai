"""Web-grounded self-learning research across public LTTS, L&T, and Custom verticals."""

from __future__ import annotations

import json
import logging
import re
import uuid
from datetime import datetime, timezone
from typing import Any
from urllib.parse import quote

from sqlalchemy.orm import Session

from database import IndustryPlaybook
from services.gemini_service import generate_json_with_failover

logger = logging.getLogger(__name__)

LTTS_LNT_CATALOG: list[dict[str, str]] = [
    # LTTS Verticals
    {
        "slug": "ltts-automotive-mobility",
        "name": "Automotive & Mobility Engineering",
        "group_entity": "LTTS",
        "segment": "EV Powertrain, BIW Tooling, ADAS & Software-Defined Vehicles",
    },
    {
        "slug": "ltts-aerospace-rail",
        "name": "Aerospace & Rail Engineering",
        "group_entity": "LTTS",
        "segment": "Avionics, Airframe Tooling, Cabin Interiors & Rolling Stock",
    },
    {
        "slug": "ltts-industrial-automation",
        "name": "Industrial Products & Automation",
        "group_entity": "LTTS",
        "segment": "Robotic Workcells, Smart Factory, PLC/SCADA & Digital Twin",
    },
    {
        "slug": "ltts-process-plant",
        "name": "Process & Plant Engineering",
        "group_entity": "LTTS",
        "segment": "EPCm, Brownfield Modernization, Piping & Modular Skids",
    },
    {
        "slug": "ltts-medtech",
        "name": "MedTech & Medical Device Automation",
        "group_entity": "LTTS",
        "segment": "ISO 13485 Cleanroom Assembly, Vision Inspection & IQ/OQ/PQ",
    },
    {
        "slug": "ltts-semiconductors",
        "name": "Semiconductors & Hi-Tech Silicon",
        "group_entity": "LTTS",
        "segment": "Wafer Handling Automation, Cleanroom Utilities & ATE Systems",
    },
    {
        "slug": "ltts-telecom-hitech",
        "name": "Telecom & Hi-Tech",
        "group_entity": "LTTS",
        "segment": "5G/ORAN Network Engineering, Lab Automation & Edge Infrastructure",
    },
    # L&T Verticals
    {
        "slug": "lt-infrastructure-epc",
        "name": "Infrastructure EPC",
        "group_entity": "L&T",
        "segment": "Metro Rail, Bridges, Airports, Expressways & Smart Buildings",
    },
    {
        "slug": "lt-power-td",
        "name": "Power Transmission & Distribution (T&D)",
        "group_entity": "L&T",
        "segment": "GIS/AIS Substations, HVDC, Grid Automation & Solar/BESS",
    },
    {
        "slug": "lt-water-effluent",
        "name": "Water & Effluent Treatment EPC",
        "group_entity": "L&T",
        "segment": "Desalination, Zero Liquid Discharge (ZLD), WTP/STP & SCADA",
    },
    {
        "slug": "lt-hydrocarbon-green-energy",
        "name": "Hydrocarbon & Green Energy",
        "group_entity": "L&T",
        "segment": "Refineries, Petrochemicals, Green Hydrogen & Electrolyzer EPC",
    },
    {
        "slug": "lt-heavy-engineering",
        "name": "Heavy Engineering",
        "group_entity": "L&T",
        "segment": "Critical Process Reactors, Heat Exchangers & Nuclear/Clean Tech",
    },
    {
        "slug": "lt-precision-defence",
        "name": "Precision Engineering & Defence",
        "group_entity": "L&T",
        "segment": "Defence Systems, Aerospace Structures & Naval Engineering",
    },
]


def slugify_industry(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", (name or "").lower()).strip("-")
    return slug or f"custom-{uuid.uuid4().hex[:6]}"


def _serialize_playbook(row: IndustryPlaybook) -> dict[str, Any]:
    return {
        "id": row.id,
        "slug": row.slug,
        "name": row.name,
        "group_entity": row.group_entity,
        "segment": row.segment,
        "heatmap_dimensions": json.loads(row.heatmap_dimensions_json or "[]"),
        "standards": json.loads(row.standards_json or "[]"),
        "bom_template": json.loads(row.bom_template_json or "[]"),
        "schedule_phases": json.loads(row.schedule_phases_json or "[]"),
        "win_themes": json.loads(row.win_themes_json or "[]"),
        "sources": json.loads(row.sources_json or "[]"),
        "last_researched_at": row.last_researched_at.isoformat() if row.last_researched_at else None,
        "auto_learned": bool(row.auto_learned),
        "researched": True,
    }


def get_learning_catalog(db: Session) -> list[dict[str, Any]]:
    """Return seeded LTTS & L&T verticals merged with persisted playbooks from SQLite."""
    rows = db.query(IndustryPlaybook).all()
    by_slug = {r.slug: r for r in rows}

    catalog: list[dict[str, Any]] = []
    seen_slugs: set[str] = set()
    for item in LTTS_LNT_CATALOG:
        slug = item["slug"]
        seen_slugs.add(slug)
        if slug in by_slug:
            catalog.append(_serialize_playbook(by_slug[slug]))
        else:
            catalog.append(
                {
                    "id": None,
                    "slug": slug,
                    "name": item["name"],
                    "group_entity": item["group_entity"],
                    "segment": item["segment"],
                    "heatmap_dimensions": [],
                    "standards": [],
                    "bom_template": [],
                    "schedule_phases": [],
                    "win_themes": [],
                    "sources": [],
                    "last_researched_at": None,
                    "auto_learned": False,
                    "researched": False,
                }
            )

    for row in rows:
        if row.slug not in seen_slugs:
            catalog.append(_serialize_playbook(row))

    return catalog


def get_playbook_by_slug_or_name(db: Session, slug_or_name: str) -> dict[str, Any] | None:
    if not slug_or_name.strip():
        return None
    slug = slugify_industry(slug_or_name)
    row = db.query(IndustryPlaybook).filter(IndustryPlaybook.slug == slug).first()
    if not row:
        row = db.query(IndustryPlaybook).filter(IndustryPlaybook.slug == slug_or_name.strip()).first()
    if not row:
        row = db.query(IndustryPlaybook).filter(IndustryPlaybook.name.ilike(slug_or_name.strip())).first()
    return _serialize_playbook(row) if row else None


def _fetch_public_reference_snippet(topic: str) -> tuple[str, list[dict[str, str]]]:
    """Fetch public encyclopedia summary via httpx when Search Grounding is unavailable on Free Tier."""
    query = topic.split("(")[0].strip()
    url = f"https://en.wikipedia.org/api/rest_v1/page/summary/{quote(query.replace(' ', '_'))}"
    try:
        res = httpx.get(url, timeout=4.0, follow_redirects=True, headers={"User-Agent": "QuoteLineAI/1.0"})
        if res.status_code == 200:
            data = res.json()
            extract = (data.get("extract") or "").strip()
            page_url = ((data.get("content_urls") or {}).get("desktop") or {}).get("page") or url
            if extract:
                return extract[:1500], [{"title": data.get("title") or topic, "url": page_url}]
    except Exception:
        pass
    return "", []


def research_industry_playbook(
    db: Session,
    industry_name: str,
    group_entity: str = "Custom",
    segment: str = "",
) -> dict[str, Any]:
    """Research an LTTS/L&T/Custom vertical through the configured provider chain and persist."""

    # Match seeded slug if applicable (handling punctuation/ampersand variations)
    norm_in = re.sub(r"[^a-z0-9]+", " ", industry_name.lower()).strip()
    matched_seed = next(
        (
            item
            for item in LTTS_LNT_CATALOG
            if re.sub(r"[^a-z0-9]+", " ", item["name"].lower()).strip() == norm_in
            or item["slug"] == slugify_industry(industry_name)
        ),
        None,
    )
    slug = matched_seed["slug"] if matched_seed else slugify_industry(industry_name)
    resolved_group = matched_seed["group_entity"] if matched_seed else (group_entity or "Custom")
    resolved_segment = segment or (matched_seed["segment"] if matched_seed else industry_name)

    prompt_body = f"""Build a comprehensive, engineering-grade Proposal Playbook for:
- Vertical / Domain: "{industry_name}"
- Organization Context: {resolved_group} ({resolved_segment})

Return ONLY a valid JSON object (no markdown outside JSON) with this exact structure:
{{
  "heatmap_dimensions": [
    {{"key": "client_program", "label": "Client & Program Governance", "required_fields": ["Client Name", "Site Location", "Engagement Model", "Currency"]}},
    {{"key": "technical_scope", "label": "Domain-Specific Technical Scope", "required_fields": ["Field 1", "Field 2", "Field 3", "Field 4"]}},
    {{"key": "tooling_controls", "label": "Equipment, Engineering & Controls", "required_fields": ["Field 1", "Field 2", "Field 3"]}},
    {{"key": "quality_standards", "label": "Compliance, Safety & Quality", "required_fields": ["Field 1", "Field 2", "Field 3"]}},
    {{"key": "schedule_site", "label": "Schedule, Utilities & Execution", "required_fields": ["Field 1", "Field 2", "Field 3"]}},
    {{"key": "commercial_risk", "label": "Commercials, Exclusions & Risk", "required_fields": ["Payment Terms", "Warranty", "Incoterms", "Exclusions"]}}
  ],
  "standards": ["Real ISO/IEC/ASME/API/FDA/IEEE standard 1", "Standard 2", "Standard 3", "Standard 4", "Standard 5"],
  "bom_template": [
    {{"category": "Engineering & Design", "item": "Representative BOM item 1", "unit": "Lot"}},
    {{"category": "Primary Equipment / Hardware", "item": "Representative BOM item 2", "unit": "Set"}},
    {{"category": "Automation & Controls", "item": "Representative BOM item 3", "unit": "Lot"}},
    {{"category": "Testing & Commissioning", "item": "FAT / SAT & Validation", "unit": "Lot"}}
  ],
  "schedule_phases": [
    {{"phase": "Basic & Detailed Engineering", "duration": "4 Weeks", "deliverable": "Design Freeze & P&ID / 3D CAD"}},
    {{"phase": "Procurement & Manufacturing", "duration": "8 Weeks", "deliverable": "Long-lead hardware & panel build"}},
    {{"phase": "FAT & Pre-Commissioning", "duration": "2 Weeks", "deliverable": "Factory Acceptance Test sign-off"}},
    {{"phase": "Site Erection, SAT & Handover", "duration": "4 Weeks", "deliverable": "SAT & SOP Handover"}}
  ],
  "win_themes": [
    {{"title": "Win Theme 1", "description": "Value proposition tailored to {resolved_group} buyers in {industry_name}."}},
    {{"title": "Win Theme 2", "description": "Lifecycle reliability, compliance, and digital twin / O&M advantage."}},
    {{"title": "Win Theme 3", "description": "Schedule predictability and risk mitigation."}}
  ]
}}

Rules:
- Keep all 6 heatmap_dimensions keys strictly: client_program, technical_scope, tooling_controls, quality_standards, schedule_site, commercial_risk.
- Adapt labels and required_fields specifically to "{industry_name}".
- Cite only genuine public industry standards; never fabricate unverified certifications.
"""

    pub_snippet, pub_sources = _fetch_public_reference_snippet(industry_name)
    extra_ctx = f"\nPublic Reference Context:\n{pub_snippet}\n" if pub_snippet else ""
    data, token_usage, _, sources_objs, grounded = generate_json_with_failover(
        prompt=f"{extra_ctx}\n{prompt_body}",
        temperature=0.2,
        prefer_grounding=True,
        return_meta=True,
    )
    sources = [s.model_dump() for s in sources_objs] if sources_objs else pub_sources

    heatmap_dims = data.get("heatmap_dimensions") or [
        {"key": "client_program", "label": "Client & Program Governance", "required_fields": ["Client Name", "Site Location", "Engagement Model", "Currency"]},
        {"key": "technical_scope", "label": f"{industry_name} Technical Scope", "required_fields": ["Capacity / KPI", "Process Spec", "Feedstock / Payload"]},
        {"key": "tooling_controls", "label": "Systems, Equipment & Controls", "required_fields": ["Primary OEM", "Automation / PLC", "Interfaces"]},
        {"key": "quality_standards", "label": "Compliance, Safety & QA", "required_fields": ["Applicable Standards", "Safety", "Acceptance Testing"]},
        {"key": "schedule_site", "label": "Schedule, Site & Utilities", "required_fields": ["Target SOP", "Site Conditions", "Utility Drops"]},
        {"key": "commercial_risk", "label": "Commercials & Exclusions", "required_fields": ["Payment Milestones", "Warranty", "Incoterms", "Exclusions"]},
    ]
    standards = [str(s) for s in (data.get("standards") or []) if s]
    bom_template = data.get("bom_template") or []
    schedule_phases = data.get("schedule_phases") or []
    win_themes = data.get("win_themes") or []

    existing = db.query(IndustryPlaybook).filter(IndustryPlaybook.slug == slug).first()
    if not existing:
        existing = IndustryPlaybook(
            id=str(uuid.uuid4()),
            slug=slug,
            name=industry_name.strip(),
            group_entity=resolved_group,
            segment=resolved_segment,
        )
        db.add(existing)
    else:
        existing.name = industry_name.strip()
        existing.group_entity = resolved_group
        existing.segment = resolved_segment

    existing.heatmap_dimensions_json = json.dumps(heatmap_dims)
    existing.standards_json = json.dumps(standards)
    existing.bom_template_json = json.dumps(bom_template)
    existing.schedule_phases_json = json.dumps(schedule_phases)
    existing.win_themes_json = json.dumps(win_themes)
    existing.sources_json = json.dumps(sources)
    existing.last_researched_at = datetime.now(timezone.utc)
    existing.auto_learned = True
    db.commit()
    db.refresh(existing)

    out = _serialize_playbook(existing)
    out["grounded"] = grounded
    out["token_usage"] = token_usage
    return out
