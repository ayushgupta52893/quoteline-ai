import { HeatmapDimension, IndustryMode, ProposalData } from "@/types/proposal";

export interface SampleScenario {
  id: string;
  title: string;
  subtitle: string;
  industry_mode: IndustryMode;
  client_name: string;
  plant_location: string;
  prompt: string;
}

export const SAMPLE_SCENARIOS: SampleScenario[] = [
  {
    id: "biw-spot-weld",
    title: "BIW Spot Welding Robotic Cell — 48 JPH",
    subtitle: "Robotics & Automation • 48 JPH, ISO 10218-2, Siemens PROFINET",
    industry_mode: "robotics",
    client_name: "Tata Motors",
    plant_location: "Pune, India",
    prompt:
      "We need a turnkey BIW Spot Welding Robotic Cell for Tata Motors (Pune Plant) targeting 48 JPH net output (85% OEE, 2-shift operation) for an EV underbody sub-assembly. Preferred robots: FANUC R-2000iC/210F with Servo Spot Weld Guns, Siemens S7-1500F TIA Portal PLC with PROFINET/PROFIsafe, Process Simulate OLP, ISO 10218-2 & ISO 13849-1 PL e safety perimeter with light curtains, and full FAT/SAT commissioning. SOP target in 24 weeks, currency USD.",
  },
  {
    id: "biw-geo-fixture",
    title: "Precision BIW Geo-Fixture & Checking Gauge Package",
    subtitle: "Tool Design • NAAMS, RPS 3-2-1, GD&T, MSA Gage R&R <= 10%",
    industry_mode: "tool_design",
    client_name: "Magna International",
    plant_location: "Troy, Michigan",
    prompt:
      "Prepare a Design & Build proposal for a Precision BIW Geo-Fixture and CMM Checking Gauge Package for Magna International (Troy, MI) for an Aluminum Door Inner Assembly. Requirements: 3-2-1 RPS datum scheme per ASME Y14.5 GD&T, NAAMS standard pins/NC blocks/shims, Tünkers power clamps, inductive Poka-Yoke part-presence sensors, CATIA V5 3D CAD + 2D drawings, D2/H13 hardened wear surfaces (58-62 HRC), MSA Gage R&R <= 10%, and CMM certification report. Delivery in 14 weeks, currency USD.",
  },
  {
    id: "auto-palletizing",
    title: "Autonomous Palletizing & Vision Cell",
    subtitle: "Hybrid Turnkey • ABB IRB 660, 3D Vision, EOAT Vacuum Gripper",
    industry_mode: "hybrid",
    client_name: "Bosch",
    plant_location: "Stuttgart, Germany",
    prompt:
      "Draft a Hybrid Turnkey proposal for Bosch (Stuttgart) for an Autonomous End-of-Line Palletizing & 3D Vision Inspection Cell handling mixed corrugated cartons at 18 cycles/min (OEE >= 88%). Scope includes custom carbon-fiber EOAT vacuum gripper (Tool Design), ABB IRB 660 robot, ABB RobotStudio OLP, 3D structured-light vision guidance, Rockwell CompactLogix GuardLogix PLC (EtherNet/IP CIP Safety), area laser scanners (ISO 13849-1 PL d), and SAT run-off. Currency EUR, target 18 weeks.",
  },
];

export function createEmptyHeatmap(mode: IndustryMode): HeatmapDimension[] {
  const labels: Record<IndustryMode, Array<[string, string, string[]]>> = {
    tool_design: [
      ["client_program", "Client & Program Metadata", ["Client Name", "Plant Location", "Engagement Model", "Currency"]],
      ["technical_scope", "Technical Scope & Part Specs", ["Tooling Type", "Part Material & Thickness", "Ergonomics"]],
      ["tooling_controls", "Tooling Standards & Sensing", ["CAD Platform", "NAAMS / Clamp OEM", "RPS Datum Scheme", "Poka-Yoke"]],
      ["quality_standards", "Quality, GD&T & Validation", ["GD&T Standard", "Gage R&R <= 10%", "CMM Certification", "HRC / Coatings"]],
      ["schedule_site", "Schedule & Buy-Off", ["Design Freeze", "FAT / SAT Criteria", "SOP Delivery"]],
      ["commercial_risk", "Commercial & Exclusions", ["Payment Milestones", "Warranty", "Incoterms", "Free-Issue Parts"]],
    ],
    robotics: [
      ["client_program", "Client & Program Metadata", ["Client Name", "Plant Location", "Program / Platform", "Currency"]],
      ["technical_scope", "Process & Performance Targets", ["Application Process", "Target JPH / Cycle Time", "OEE Target"]],
      ["tooling_controls", "Robotics, Tooling & PLC/HMI", ["Robot OEM", "PLC / Fieldbus", "OLP Simulation", "EOAT / Weld Kit"]],
      ["quality_standards", "Functional Safety & Quality", ["Safety PL d/e", "ISO 10218-2", "FAT / SAT Protocol"]],
      ["schedule_site", "Schedule, Layout & Utilities", ["SOP Date", "Floor Footprint", "Brownfield / Greenfield"]],
      ["commercial_risk", "Commercial & Exclusions", ["Payment Milestones", "Warranty", "Incoterms", "Free-Issue Parts"]],
    ],
    hybrid: [
      ["client_program", "Client & Program Metadata", ["Client Name", "Location", "Engagement Model", "Currency"]],
      ["technical_scope", "Technical Scope & KPIs", ["Process & Tooling Scope", "Cycle Time / JPH", "OEE Target"]],
      ["tooling_controls", "Tooling, Robotics & Controls", ["Robot OEM & EOAT", "NAAMS / Datum", "PLC / OLP"]],
      ["quality_standards", "Standards, Safety & QA", ["ISO 10218-2 / PL d-e", "GD&T / CMM", "FAT / SAT"]],
      ["schedule_site", "Schedule & Site Readiness", ["SOP Date", "Site Constraints", "Utilities"]],
      ["commercial_risk", "Commercial & Exclusions", ["Payment Milestones", "Warranty", "Incoterms", "Exclusions"]],
    ],
    custom: [
      ["client_program", "Client & Program Metadata", ["Client Name", "Location", "Program Name", "Currency"]],
      ["technical_scope", "Technical Scope & KPIs", ["Core Scope", "Performance KPI", "Capacity"]],
      ["tooling_controls", "Systems & Controls", ["Primary Systems", "Controls / Software", "Interfaces"]],
      ["quality_standards", "Standards & QA", ["Applicable Standards", "Safety", "Acceptance Testing"]],
      ["schedule_site", "Schedule & Site", ["Target Go-Live", "Site Constraints", "Utilities"]],
      ["commercial_risk", "Commercial & Exclusions", ["Payment Milestones", "Warranty", "Incoterms", "Exclusions"]],
    ],
  };

  return (labels[mode] || labels.robotics).map(([key, label, missing]) => ({
    key,
    label,
    score: 0,
    captured_fields: [],
    missing_fields: missing,
  }));
}

export function createInitialProposal(mode: IndustryMode = "robotics"): ProposalData {
  return {
    title: "Technical & Commercial Engineering Proposal",
    executive_summary:
      "Start a conversation, upload an RFQ document, or load a 1-click sample scenario to draft a complete multi-format engineering proposal.",
    industry_mode: mode,
    custom_industry_name: "",
    identity: {
      sender_company: "QuoteLine Engineering Systems",
      client_name: "",
      proposal_ref: `QL-${new Date().getFullYear()}-001`,
      watermark_text: "CONFIDENTIAL — DRAFT",
      watermark_opacity: 0.12,
      currency: "USD",
      date_str: new Date().toISOString().slice(0, 10),
    },
    word_sections: [],
    compliance_matrix: [],
    bom_items: [],
    tax_rate_percent: 0,
    contingency_percent: 0,
    milestones: [],
    slides: [],
    assumptions: [],
    exclusions: [],
    clarifications_required: [],
    readiness_score: 0,
    heatmap: createEmptyHeatmap(mode),
  };
}
