"""Strict Pydantic v2 schemas shared across API endpoints, Gemini outputs, and exporters."""

from __future__ import annotations

from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


IndustryMode = Literal["tool_design", "robotics", "hybrid", "custom"]
WorkflowStage = Literal["discovery", "research", "confirm_draft", "format_showcase", "approved"]
ComplianceStatus = Literal["Compliant", "Partial", "Deviation", "Clarification Required"]
RiskLevel = Literal["Low", "Medium", "High"]
SlideLayout = Literal[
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
]
SlideVisualType = Literal[
    "none",
    "kpi_cards",
    "cell_architecture",
    "compliance_grid",
    "gantt_timeline",
    "bom_breakdown",
]
MemoryCategory = Literal["Client-Specific", "Industry Standard", "Writing Style"]


class DocumentIdentity(BaseModel):
    sender_company: str = "QuoteLine Engineering Systems"
    client_name: str = ""
    proposal_ref: str = "QL-2026-001"
    watermark_text: str = "CONFIDENTIAL — DRAFT"
    watermark_opacity: float = Field(default=0.12, ge=0.0, le=0.5)
    currency: str = "USD"
    date_str: str = ""


class WordSection(BaseModel):
    id: str
    number: str
    title: str
    content: str
    callout: Optional[str] = None
    callout_type: Optional[Literal["info", "warning", "clarification"]] = "info"


class ComplianceRow(BaseModel):
    id: str
    clause_id: str
    category: str
    requirement: str
    status: ComplianceStatus = "Clarification Required"
    remarks: str = ""
    risk_level: RiskLevel = "Medium"


class BomItem(BaseModel):
    id: str
    item_no: str
    item: str
    specification: str = ""
    qty: float = 1.0
    unit: str = "Lot"
    unit_cost: float = 0.0
    category: str = "Engineering & Hardware"

    @property
    def extended_cost(self) -> float:
        return round(float(self.qty) * float(self.unit_cost), 2)


class MilestoneRow(BaseModel):
    id: str
    phase: str
    duration: str
    deliverable: str
    owner: str = "Joint / Vendor"
    target_week: str = ""


class SlideKPI(BaseModel):
    label: str
    value: str


class SlideData(BaseModel):
    id: str
    slide_number: int
    title: str
    subtitle: str = ""
    layout: SlideLayout = "summary"
    visual_type: SlideVisualType = "none"
    bullets: list[str] = Field(default_factory=list)
    kpis: list[SlideKPI] = Field(default_factory=list)
    speaker_notes: str = ""


class HeatmapDimension(BaseModel):
    key: str
    label: str
    score: int = Field(default=0, ge=0, le=100)
    captured_fields: list[str] = Field(default_factory=list)
    missing_fields: list[str] = Field(default_factory=list)


class ProposalData(BaseModel):
    title: str = "Technical & Commercial Engineering Proposal"
    executive_summary: str = ""
    industry_mode: IndustryMode = "robotics"
    custom_industry_name: str = ""
    identity: DocumentIdentity = Field(default_factory=DocumentIdentity)
    word_sections: list[WordSection] = Field(default_factory=list)
    compliance_matrix: list[ComplianceRow] = Field(default_factory=list)
    bom_items: list[BomItem] = Field(default_factory=list)
    tax_rate_percent: float = 0.0
    contingency_percent: float = 0.0
    milestones: list[MilestoneRow] = Field(default_factory=list)
    slides: list[SlideData] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    exclusions: list[str] = Field(default_factory=list)
    clarifications_required: list[str] = Field(default_factory=list)
    readiness_score: int = Field(default=0, ge=0, le=100)
    heatmap: list[HeatmapDimension] = Field(default_factory=list)


class SourceCitation(BaseModel):
    title: str
    url: str
    snippet: str = ""


class WinTheme(BaseModel):
    id: str
    title: str
    description: str
    enabled: bool = True


class ClientResearchRequest(BaseModel):
    client_name: str
    plant_location: str = ""
    industry_mode: IndustryMode = "robotics"
    custom_industry_name: str = ""
    thread_id: Optional[str] = None


class TokenUsage(BaseModel):
    model: str = "gemini-3.5-flash-lite"
    input_tokens: int = 0
    output_tokens: int = 0
    total_tokens: int = 0
    powered_by: str = "Gemini API"
    provider: str = ""


class ClientResearchResult(BaseModel):
    client_name: str
    overview: str
    manufacturing_footprint: list[str] = Field(default_factory=list)
    strategic_priorities: list[str] = Field(default_factory=list)
    supplier_standards: list[str] = Field(default_factory=list)
    win_themes: list[WinTheme] = Field(default_factory=list)
    sources: list[SourceCitation] = Field(default_factory=list)
    searched_at: str = ""
    grounded: bool = True
    research_mode_label: str = "Live Web Grounding"
    token_usage: TokenUsage = Field(default_factory=TokenUsage)


class ChatHistoryItem(BaseModel):
    role: Literal["user", "assistant", "system"]
    content: str


class WelcomeRequest(BaseModel):
    thread_id: Optional[str] = None
    industry_mode: IndustryMode = "robotics"
    custom_industry_name: str = ""


class ChatRequest(BaseModel):
    thread_id: Optional[str] = None
    message: str = ""
    mode: Literal["chat", "welcome"] = "chat"
    industry_mode: IndustryMode = "robotics"
    custom_industry_name: str = ""
    history: list[ChatHistoryItem] = Field(default_factory=list)
    proposal: Optional[ProposalData] = None
    client_research: Optional[ClientResearchResult] = None
    force_draft: bool = False
    rfq_context: str = ""


class SuggestedMemory(BaseModel):
    category: MemoryCategory = "Industry Standard"
    client_name: str = ""
    industry_mode: str = ""
    rule_text: str


class AgentTurnResponse(BaseModel):
    thread_id: str
    assistant_message: str
    stage: WorkflowStage = "discovery"
    quick_replies: list[str] = Field(default_factory=list)
    should_trigger_research: bool = False
    detected_client_name: Optional[str] = None
    captured_summary: list[str] = Field(default_factory=list)
    missing_summary: list[str] = Field(default_factory=list)
    heatmap_scores: list[HeatmapDimension] = Field(default_factory=list)
    readiness_score: int = 0
    proposal_patch: Optional[dict[str, Any]] = None
    suggested_memory_rule: Optional[SuggestedMemory] = None
    requires_confirmation: bool = False
    token_usage: TokenUsage = Field(default_factory=TokenUsage)


class LearnRequest(BaseModel):
    thread_id: Optional[str] = None
    client_name: str = ""
    industry_mode: IndustryMode = "robotics"
    original_proposal: ProposalData
    edited_proposal: ProposalData


class MemoryCreateRequest(BaseModel):
    category: MemoryCategory = "Industry Standard"
    scope: Literal["client", "industry", "style", "global"] = "global"
    client_name: str = ""
    industry_mode: str = ""
    industry_slug: str = ""
    rule_text: str
    source: str = "manual"
    source_type: Literal["manual", "edit_feedback", "auto_research"] = "manual"
    confidence: float = 1.0


class MemoryUpdateRequest(BaseModel):
    category: Optional[MemoryCategory] = None
    rule_text: Optional[str] = None
    client_name: Optional[str] = None
    industry_mode: Optional[str] = None
    industry_slug: Optional[str] = None


class MemoryResponse(BaseModel):
    id: str
    scope: str
    category: str
    client_name: str
    industry_mode: str
    industry_slug: str = ""
    rule_text: str
    source: str
    source_type: str = "manual"
    confidence: float = 1.0
    times_applied: int = 0
    created_at: str


class ResearchIndustryRequest(BaseModel):
    industry_name: str
    group_entity: Literal["LTTS", "L&T", "Custom"] = "Custom"
    segment: str = ""


class FeedbackLearnRequest(BaseModel):
    original_text: str
    edited_text: str
    industry_slug: str = ""
    section_name: str = ""


class ExportRequest(BaseModel):
    proposal: ProposalData
    client_research: Optional[ClientResearchResult] = None


class ThreadUpdateRequest(BaseModel):
    title: Optional[str] = None
    industry_mode: Optional[IndustryMode] = None
    custom_industry_name: Optional[str] = None
    client_name: Optional[str] = None
    stage: Optional[WorkflowStage] = None
    proposal: Optional[ProposalData] = None
    client_research: Optional[ClientResearchResult] = None
