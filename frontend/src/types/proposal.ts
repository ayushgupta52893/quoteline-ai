export type IndustryMode = "tool_design" | "robotics" | "hybrid" | "custom";
export type WorkflowStage = "discovery" | "research" | "confirm_draft" | "format_showcase" | "approved";
export type ComplianceStatus = "Compliant" | "Partial" | "Deviation" | "Clarification Required";
export type RiskLevel = "Low" | "Medium" | "High";
export type SlideLayout =
  | "cover"
  | "kpis"
  | "diagram"
  | "matrix"
  | "gantt"
  | "chart"
  | "summary"
  | "title"
  | "architecture"
  | "compliance"
  | "timeline"
  | "commercial"
  | "bullets";
export type SlideVisualType =
  | "none"
  | "kpi_cards"
  | "cell_architecture"
  | "compliance_grid"
  | "gantt_timeline"
  | "bom_breakdown";
export type MemoryCategory = "Client-Specific" | "Industry Standard" | "Writing Style";
export type StudioTab = "readiness" | "word" | "excel" | "ppt" | "pdf";

export interface DocumentIdentity {
  sender_company: string;
  client_name: string;
  proposal_ref: string;
  watermark_text: string;
  watermark_opacity: number;
  currency: string;
  date_str: string;
}

export interface WordSection {
  id: string;
  number: string;
  title: string;
  content: string;
  callout?: string | null;
  callout_type?: "info" | "warning" | "clarification" | null;
}

export interface ComplianceRow {
  id: string;
  clause_id: string;
  category: string;
  requirement: string;
  status: ComplianceStatus;
  remarks: string;
  risk_level: RiskLevel;
}

export interface BomItem {
  id: string;
  item_no: string;
  item: string;
  specification: string;
  qty: number;
  unit: string;
  unit_cost: number;
  category: string;
}

export interface MilestoneRow {
  id: string;
  phase: string;
  duration: string;
  deliverable: string;
  owner: string;
  target_week?: string;
}

export interface SlideKPI {
  label: string;
  value: string;
}

export interface SlideData {
  id: string;
  slide_number: number;
  title: string;
  subtitle: string;
  layout: SlideLayout;
  visual_type?: SlideVisualType;
  bullets: string[];
  kpis: SlideKPI[];
  speaker_notes: string;
}

export interface HeatmapDimension {
  key: string;
  label: string;
  score: number;
  captured_fields: string[];
  missing_fields: string[];
}

export interface ProposalData {
  title: string;
  executive_summary: string;
  industry_mode: IndustryMode;
  custom_industry_name: string;
  identity: DocumentIdentity;
  word_sections: WordSection[];
  compliance_matrix: ComplianceRow[];
  bom_items: BomItem[];
  tax_rate_percent: number;
  contingency_percent: number;
  milestones: MilestoneRow[];
  slides: SlideData[];
  assumptions: string[];
  exclusions: string[];
  clarifications_required: string[];
  readiness_score: number;
  heatmap: HeatmapDimension[];
}

export interface SourceCitation {
  title: string;
  url: string;
  snippet: string;
}

export interface WinTheme {
  id: string;
  title: string;
  description: string;
  enabled: boolean;
}

export interface TokenUsage {
  model: string;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  powered_by: string;
}

export interface ClientResearchResult {
  client_name: string;
  overview: string;
  manufacturing_footprint: string[];
  strategic_priorities: string[];
  supplier_standards: string[];
  win_themes: WinTheme[];
  sources: SourceCitation[];
  searched_at: string;
  grounded?: boolean;
  research_mode_label?: string;
  token_usage?: TokenUsage;
}

export interface ChatMessageItem {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  created_at?: string;
  stage?: WorkflowStage;
  quick_replies?: string[];
  captured_summary?: string[];
  missing_summary?: string[];
  requires_confirmation?: boolean;
  research_card?: ClientResearchResult;
  token_usage?: TokenUsage;
}

export interface SuggestedMemory {
  category: MemoryCategory;
  client_name: string;
  industry_mode: string;
  rule_text: string;
}

export interface AgentTurnResponse {
  thread_id: string;
  assistant_message: string;
  stage: WorkflowStage;
  quick_replies: string[];
  should_trigger_research: boolean;
  detected_client_name?: string | null;
  captured_summary: string[];
  missing_summary: string[];
  heatmap_scores: HeatmapDimension[];
  readiness_score: number;
  proposal_patch?: ProposalData | null;
  suggested_memory_rule?: SuggestedMemory | null;
  requires_confirmation: boolean;
  token_usage?: TokenUsage;
}

export interface MemoryRule {
  id: string;
  scope: "client" | "industry" | "style" | "global";
  category: MemoryCategory;
  client_name: string;
  industry_mode: string;
  industry_slug?: string;
  rule_text: string;
  source: string;
  source_type?: string;
  confidence?: number;
  times_applied?: number;
  created_at: string;
}

export interface PlaybookCatalogItem {
  id: string | null;
  slug: string;
  name: string;
  group_entity: "LTTS" | "L&T" | "Custom";
  segment: string;
  heatmap_dimensions: Array<{ key: string; label: string; required_fields: string[] }>;
  standards: string[];
  bom_template: Array<{ category: string; item: string; unit: string }>;
  schedule_phases: Array<{ phase: string; duration: string; deliverable: string }>;
  win_themes: Array<{ title: string; description: string }>;
  sources: Array<{ title: string; url: string }>;
  last_researched_at: string | null;
  auto_learned: boolean;
  researched: boolean;
  grounded?: boolean;
  token_usage?: TokenUsage;
}

export interface ReferenceDocumentItem {
  id: string;
  filename: string;
  file_type: "pdf" | "docx" | "txt" | "md";
  industry_slug: string;
  doc_category: "standard" | "whitepaper" | "spec_guide" | "template";
  scope: "global_public" | "thread_only";
  chunk_count: number;
  embeddings_stored?: number;
  retrieval_ready?: string;
  uploaded_at: string;
}

export interface ThreadSummary {
  id: string;
  title: string;
  industry_mode: IndustryMode;
  custom_industry_name: string;
  client_name: string;
  stage: WorkflowStage;
  updated_at: string;
}

export interface WorkspaceBackup {
  version: string;
  exported_at: string;
  thread: ThreadSummary;
  messages: ChatMessageItem[];
  proposal: ProposalData;
  original_draft: ProposalData | null;
  client_research: ClientResearchResult | null;
}
