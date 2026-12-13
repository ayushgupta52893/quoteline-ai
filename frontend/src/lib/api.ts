import {
  AgentTurnResponse,
  ClientResearchResult,
  IndustryMode,
  MemoryCategory,
  MemoryRule,
  PlaybookCatalogItem,
  ProposalData,
  ReferenceDocumentItem,
  ThreadSummary,
  TokenUsage,
  WorkflowStage,
} from "@/types/proposal";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

async function apiFetch<T>(path: string, init?: RequestInit, maxRetries = 2): Promise<T> {
  let attempt = 0;
  while (true) {
    let res: Response;
    try {
      res = await fetch(`${API_BASE}${path}`, {
        ...init,
        headers: {
          ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
          ...(init?.headers || {}),
        },
      });
    } catch (netErr) {
      const msg = netErr instanceof Error ? netErr.message : "Network error";
      throw new Error(`Cannot reach backend API at ${API_BASE}${path} (${msg}). Ensure FastAPI is running.`);
    }
    if (res.ok) {
      return res.json() as Promise<T>;
    }

    let detail = `Request failed (${res.status})`;
    try {
      const rawText = await res.text();
      if (rawText) {
        try {
          const errBody = JSON.parse(rawText);
          detail = errBody?.detail ? String(errBody.detail) : rawText;
        } catch {
          detail = rawText;
        }
      }
    } catch {
      // ignore body read errors
    }

    const isRateLimit =
      res.status === 429 ||
      ((res.status === 502 || res.status === 503) &&
        /429|resource_exhausted|quota|rate/i.test(detail));

    if (isRateLimit && attempt < maxRetries) {
      const delayMs = 1500 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      attempt += 1;
      continue;
    }

    throw new Error(detail);
  }
}

export async function checkHealth(): Promise<{ status: string; gemini_configured: boolean; model: string }> {
  return apiFetch("/health");
}

export async function listThreads(q = ""): Promise<ThreadSummary[]> {
  const qs = q ? `?q=${encodeURIComponent(q)}` : "";
  return apiFetch(`/api/threads${qs}`);
}

export async function createThread(payload: Partial<ThreadSummary>): Promise<ThreadSummary> {
  return apiFetch("/api/threads", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getThreadDetail(threadId: string): Promise<{
  thread: ThreadSummary;
  messages: Array<{ id: string; role: "user" | "assistant" | "system"; content: string; metadata: Record<string, unknown>; created_at: string }>;
  proposal: ProposalData | null;
  original_draft: ProposalData | null;
  client_research: ClientResearchResult | null;
}> {
  return apiFetch(`/api/threads/${encodeURIComponent(threadId)}`);
}

export async function saveThreadState(
  threadId: string,
  payload: {
    title?: string;
    industry_mode?: IndustryMode;
    custom_industry_name?: string;
    client_name?: string;
    stage?: WorkflowStage;
    proposal?: ProposalData;
    client_research?: ClientResearchResult | null;
  }
): Promise<void> {
  await apiFetch(`/api/threads/${encodeURIComponent(threadId)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteThread(threadId: string): Promise<void> {
  await apiFetch(`/api/threads/${encodeURIComponent(threadId)}`, { method: "DELETE" });
}

export async function fetchWelcomeTurn(payload?: {
  thread_id?: string | null;
  industry_mode?: IndustryMode;
  custom_industry_name?: string;
}): Promise<AgentTurnResponse> {
  return apiFetch("/api/chat/welcome", {
    method: "POST",
    body: JSON.stringify(payload || {}),
  });
}

export async function sendChatTurn(payload: {
  thread_id?: string | null;
  message: string;
  industry_mode: IndustryMode;
  custom_industry_name: string;
  history: Array<{ role: "user" | "assistant" | "system"; content: string }>;
  proposal: ProposalData | null;
  client_research: ClientResearchResult | null;
  force_draft?: boolean;
  rfq_context?: string;
}): Promise<AgentTurnResponse> {
  return apiFetch("/api/chat", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function draftProposal(payload: {
  thread_id?: string | null;
  message: string;
  industry_mode: IndustryMode;
  custom_industry_name: string;
  history: Array<{ role: "user" | "assistant" | "system"; content: string }>;
  proposal: ProposalData | null;
  client_research: ClientResearchResult | null;
  rfq_context?: string;
}): Promise<AgentTurnResponse> {
  return apiFetch("/api/draft", {
    method: "POST",
    body: JSON.stringify({ ...payload, force_draft: true }),
  });
}

export async function uploadRfqFile(file: File): Promise<{
  filename: string;
  extension: string;
  char_count: number;
  summary_meta: string;
  truncated: string;
  extracted_text: string;
}> {
  const form = new FormData();
  form.append("file", file);
  return apiFetch("/api/upload-rfq", {
    method: "POST",
    body: form,
  });
}

export async function researchClient(payload: {
  client_name: string;
  plant_location?: string;
  industry_mode: IndustryMode;
  custom_industry_name?: string;
  thread_id?: string | null;
}): Promise<ClientResearchResult> {
  return apiFetch("/api/research-client", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function synthesizeCustomIndustry(industry_name: string): Promise<Record<string, unknown>> {
  return apiFetch("/api/custom-industry", {
    method: "POST",
    body: JSON.stringify({ industry_name }),
  });
}

export async function learnFromEdits(payload: {
  thread_id?: string | null;
  client_name: string;
  industry_mode: IndustryMode;
  original_proposal: ProposalData;
  edited_proposal: ProposalData;
}): Promise<{ learned_count: number; rules: MemoryRule[] }> {
  return apiFetch("/api/learn", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function listMemories(params?: {
  client_name?: string;
  industry_mode?: string;
  category?: string;
}): Promise<MemoryRule[]> {
  const qs = new URLSearchParams();
  if (params?.client_name) qs.set("client_name", params.client_name);
  if (params?.industry_mode) qs.set("industry_mode", params.industry_mode);
  if (params?.category) qs.set("category", params.category);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiFetch(`/api/memories${suffix}`);
}

export async function createMemory(payload: {
  category: MemoryCategory;
  scope: "client" | "industry" | "style" | "global";
  client_name: string;
  industry_mode: string;
  rule_text: string;
  source?: string;
}): Promise<MemoryRule> {
  return apiFetch("/api/memories", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateMemory(
  id: string,
  payload: Partial<{ category: MemoryCategory; rule_text: string; client_name: string; industry_mode: string }>
): Promise<MemoryRule> {
  return apiFetch(`/api/memories/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteMemory(id: string): Promise<void> {
  await apiFetch(`/api/memories/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function getLearningCatalog(): Promise<{ catalog: PlaybookCatalogItem[] }> {
  return apiFetch("/api/learning/catalog");
}

export async function researchIndustryPlaybook(payload: {
  industry_name: string;
  group_entity: "LTTS" | "L&T" | "Custom";
  segment?: string;
}): Promise<PlaybookCatalogItem> {
  return apiFetch("/api/learning/research-industry", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function listReferenceDocuments(industry_slug = ""): Promise<{ documents: ReferenceDocumentItem[] }> {
  const qs = industry_slug ? `?industry_slug=${encodeURIComponent(industry_slug)}` : "";
  return apiFetch(`/api/learning/documents${qs}`);
}

export async function uploadReferenceDocument(payload: {
  file: File;
  industry_slug: string;
  doc_category: "standard" | "whitepaper" | "spec_guide" | "template";
  scope: "global_public" | "thread_only";
}): Promise<ReferenceDocumentItem> {
  const form = new FormData();
  form.append("file", payload.file);
  form.append("industry_slug", payload.industry_slug);
  form.append("doc_category", payload.doc_category);
  form.append("scope", payload.scope);
  return apiFetch("/api/learning/upload-document", {
    method: "POST",
    body: form,
  });
}

export async function deleteReferenceDocument(docId: string): Promise<void> {
  await apiFetch(`/api/learning/documents/${encodeURIComponent(docId)}`, { method: "DELETE" });
}

export async function submitFeedbackLearn(payload: {
  original_text: string;
  edited_text: string;
  industry_slug: string;
  section_name: string;
}): Promise<{
  learned_count: number;
  skipped_duplicates: number;
  rules: MemoryRule[];
  token_usage?: TokenUsage;
}> {
  return apiFetch("/api/learning/feedback", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function downloadProposalBinary(
  format: "docx" | "xlsx" | "pptx" | "pdf",
  proposal: ProposalData,
  clientResearch: ClientResearchResult | null
): Promise<void> {
  const res = await fetch(`${API_BASE}/api/export/${format}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ proposal, client_research: clientResearch }),
  });
  if (!res.ok) {
    let detail = `Export failed (${res.status})`;
    try {
      const j = await res.json();
      if (j?.detail) detail = String(j.detail);
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  const blob = await res.blob();
  const cd = res.headers.get("Content-Disposition") || "";
  const match = cd.match(/filename="([^"]+)"/);
  const filename = match?.[1] || `${proposal.identity.proposal_ref || "QuoteLine_Proposal"}.${format}`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
