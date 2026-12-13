"use client";

import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  ExternalLink,
  FileText,
  GitBranch,
  Globe,
  Loader2,
  Paperclip,
  RefreshCw,
  Rocket,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from "lucide-react";
import { SAMPLE_SCENARIOS, SampleScenario } from "@/lib/samples";
import { ChatMessageItem, ClientResearchResult, IndustryMode, StudioTab, WorkflowStage } from "@/types/proposal";
import BrandLogo from "@/components/BrandLogo";

interface ChatPaneProps {
  messages: ChatMessageItem[];
  stage: WorkflowStage;
  industryMode: IndustryMode;
  isSending: boolean;
  isResearching: boolean;
  uploadedRfqName: string | null;
  clientResearch: ClientResearchResult | null;
  sessionTokens: number;
  chatError: string | null;
  onRetryError: () => void;
  onDismissError: () => void;
  onSendMessage: (text: string, options?: { forceDraft?: boolean }) => void;
  onSelectSample: (sample: SampleScenario) => void;
  onUploadRfq: (file: File) => void;
  onEditAndRerun: (msgIndex: number, newText: string) => void;
  onRegenerate: (msgIndex: number) => void;
  onForkFromMessage: (msgIndex: number) => void;
  onApproveAndPreview: () => void;
  onPreviewFormat: (tab: StudioTab, promptLabel: string) => void;
  onEditManually: () => void;
  onToggleWinTheme: (id: string) => void;
  onSlashCommand: (cmd: string) => void;
}

const SLASH_COMMANDS = [
  { cmd: "/research", desc: "Run live Google Search Grounding for the current client" },
  { cmd: "/draft", desc: "Generate full structured multi-format proposal draft now" },
  { cmd: "/preview", desc: "Sync & open format preview (/preview word|excel|ppt|pdf)" },
  { cmd: "/audit", desc: "Audit open [CLARIFICATION REQUIRED] gaps and risks" },
  { cmd: "/export", desc: "Open PDF & Export Hub for .docx, .xlsx, .pptx, .pdf" },
  { cmd: "/remember", desc: "Save a preference rule to persistent scoped memory" },
];

export default function ChatPane({
  messages,
  stage,
  isSending,
  isResearching,
  uploadedRfqName,
  clientResearch,
  sessionTokens,
  chatError,
  onRetryError,
  onDismissError,
  onSendMessage,
  onSelectSample,
  onUploadRfq,
  onEditAndRerun,
  onRegenerate,
  onForkFromMessage,
  onApproveAndPreview,
  onPreviewFormat,
  onEditManually,
  onToggleWinTheme,
  onSlashCommand,
}: ChatPaneProps) {
  const [input, setInput] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingMsgIdx, setEditingMsgIdx] = useState<number | null>(null);
  const [editingText, setEditingText] = useState("");
  const [researchCollapsed, setResearchCollapsed] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isSending, isResearching]);

  const showSlashMenu = input.startsWith("/") && !input.includes(" ");
  const filteredSlash = SLASH_COMMANDS.filter((c) => c.cmd.startsWith(input.toLowerCase()));

  const handleSubmit = () => {
    const trimmed = input.trim();
    if (!trimmed || isSending) return;
    if (trimmed.startsWith("/")) {
      const baseCmd = trimmed.split(" ")[0].toLowerCase();
      if (["/research", "/draft", "/preview", "/audit", "/export", "/remember"].includes(baseCmd)) {
        setInput("");
        onSlashCommand(trimmed);
        return;
      }
    }
    setInput("");
    onSendMessage(trimmed);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) onUploadRfq(f);
  };

  const stageLabel: Record<WorkflowStage, string> = {
    discovery: "Discovery",
    research: "Client Intelligence",
    confirm_draft: "Review & Confirm Gate",
    format_showcase: "Format Showcase",
    approved: "Approved & Ready",
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      className={`relative flex h-full flex-col bg-white dark:bg-slate-950 ${
        dragOver ? "ring-2 ring-inset ring-blue-500" : ""
      }`}
    >
      {/* Pane Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 bg-white/75 px-3 py-2 backdrop-blur-xl sm:px-4 sm:py-2.5 dark:border-slate-800/70 dark:bg-slate-950/75">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            Conversational Engineering Copilot
          </span>
          <span className="rounded-full bg-slate-100/90 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800/90 dark:text-slate-300">
            {stageLabel[stage]}
          </span>
          <span
            className="inline-flex items-center gap-1 rounded-full border border-indigo-200/80 bg-indigo-50/80 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 backdrop-blur-sm dark:border-indigo-800/80 dark:bg-indigo-950/60 dark:text-indigo-300"
            title="Cumulative real AI tokens consumed in this session"
          >
            <Sparkles className="h-2.5 w-2.5" />
            Session Tokens: {sessionTokens.toLocaleString()}
          </span>
        </div>
        <button
          disabled={isSending}
          onClick={() => onSendMessage("Draft the full multi-format proposal now using all gathered inputs and tag missing specs as [CLARIFICATION REQUIRED].", { forceDraft: true })}
          className="glass-pill-btn inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-blue-600/95 px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm ring-1 ring-blue-500/30 hover:bg-blue-700 disabled:opacity-50"
        >
          <Rocket className="h-3 w-3" />
          Draft Proposal Now
        </button>
      </div>

      {/* Explicit Backend / API Error Banner with Retry */}
      {chatError && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-900 sm:flex-nowrap sm:gap-3 sm:px-4 dark:border-rose-900 dark:bg-rose-950/70 dark:text-rose-100">
          <div className="flex min-w-0 items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span className="break-words font-medium">{chatError}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              onClick={onRetryError}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
            <button
              onClick={onDismissError}
              className="min-h-[36px] rounded-lg px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100 dark:text-rose-300 dark:hover:bg-rose-900/50"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Chat Stream */}
      <div className="flex-1 space-y-4 overflow-y-auto px-3 py-3 sm:px-4 sm:py-4">
        {messages.length <= 1 && (
          <div className="rounded-2xl border border-slate-200/80 bg-white/65 p-3.5 shadow-xs backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                <BrandLogo variant="mark" size="xs" />
                <span>Quick Start: Upload RFQ or Run a 1-Click Sample</span>
              </div>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="glass-pill-btn inline-flex items-center gap-1.5 rounded-lg border border-slate-300/80 bg-white/80 px-2.5 py-1 text-[11px] font-medium text-slate-700 backdrop-blur-sm hover:bg-white dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Upload className="h-3 w-3 text-blue-600" />
                Upload RFQ (.pdf, .xlsx, .docx)
              </button>
            </div>
            <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
              {SAMPLE_SCENARIOS.map((s) => (
                <button
                  key={s.id}
                  onClick={() => onSelectSample(s)}
                  className="group rounded-xl border border-slate-200 bg-white p-2.5 text-left transition hover:border-blue-400 hover:shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-600"
                >
                  <div className="truncate text-[11px] font-semibold text-slate-900 group-hover:text-blue-600 dark:text-white dark:group-hover:text-blue-400">
                    {s.title}
                  </div>
                  <div className="mt-0.5 truncate text-[10px] text-slate-500 dark:text-slate-400">
                    {s.client_name} • {s.industry_mode.replace("_", " ")}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Live Search Loading Banner */}
        {isResearching && (
          <div className="flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50/80 px-3.5 py-2.5 text-xs text-blue-800 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-200">
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
            <span>Running live Google Search Grounding for client footprint, standards & win themes...</span>
          </div>
        )}

        {/* Client Intelligence Card (Collapsible when present) */}
        {clientResearch && (
          <div
            className={`rounded-2xl border p-3.5 ${
              clientResearch.grounded === false
                ? "border-amber-200 bg-amber-50/40 dark:border-amber-900/60 dark:bg-amber-950/20"
                : "border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/60 dark:bg-emerald-950/20"
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <Globe
                  className={`h-4 w-4 ${
                    clientResearch.grounded === false
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-emerald-600 dark:text-emerald-400"
                  }`}
                />
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  {clientResearch.grounded === false ? "Client Brief" : "Live Client Intelligence"}:{" "}
                  {clientResearch.client_name}
                </span>
                {clientResearch.grounded === false ? (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-900/60 dark:text-amber-300">
                    {clientResearch.research_mode_label || "AI Knowledge Brief - link billing for live web search"}
                  </span>
                ) : (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300">
                    {clientResearch.sources.length} cited source{clientResearch.sources.length === 1 ? "" : "s"}
                  </span>
                )}
              </div>
              <button
                onClick={() => setResearchCollapsed((v) => !v)}
                className="rounded p-1 text-slate-500 hover:bg-white/70 dark:hover:bg-slate-800"
              >
                {researchCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
              </button>
            </div>
            {!researchCollapsed && (
              <div className="mt-2.5 space-y-2.5 text-xs">
                <p className="leading-relaxed text-slate-700 dark:text-slate-300">{clientResearch.overview}</p>
                {clientResearch.win_themes.length > 0 && (
                  <div>
                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      Toggle Win Themes for Executive Summary
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {clientResearch.win_themes.map((wt) => (
                        <button
                          key={wt.id}
                          onClick={() => onToggleWinTheme(wt.id)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                            wt.enabled
                              ? "border-emerald-300 bg-white text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200"
                              : "border-slate-200 bg-slate-100 text-slate-400 line-through dark:border-slate-800 dark:bg-slate-900"
                          }`}
                          title={wt.description}
                        >
                          <Check className={`h-3 w-3 ${wt.enabled ? "opacity-100" : "opacity-30"}`} />
                          {wt.title}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {clientResearch.sources.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {clientResearch.sources.map((src, i) => (
                      <a
                        key={i}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] text-blue-700 hover:underline dark:border-slate-700 dark:bg-slate-900 dark:text-blue-400"
                      >
                        <ExternalLink className="h-2.5 w-2.5" />
                        <span className="max-w-[180px] truncate">{src.title}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Message Turns */}
        {messages.map((msg, idx) => {
          const isUser = msg.role === "user";
          return (
            <div key={msg.id} className={`group flex flex-col ${isUser ? "items-end" : "items-start"}`}>
              <div
                className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs sm:max-w-[85%] sm:px-4 sm:py-3 lg:max-w-[78%] ${
                  isUser
                    ? "bg-slate-900 text-white dark:bg-blue-600"
                    : "border border-slate-200 bg-slate-50/70 text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                }`}
              >
                {editingMsgIdx === idx ? (
                  <div className="space-y-2">
                    <textarea
                      value={editingText}
                      onChange={(e) => setEditingText(e.target.value)}
                      rows={3}
                      className="w-full min-w-0 rounded-lg border border-slate-400 bg-white p-2 text-base text-slate-900 outline-none sm:text-xs"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        onClick={() => setEditingMsgIdx(null)}
                        className="rounded px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => {
                          if (editingText.trim()) onEditAndRerun(idx, editingText.trim());
                          setEditingMsgIdx(null);
                        }}
                        className="rounded bg-blue-500 px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        Save & Re-run
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="whitespace-pre-wrap">{msg.content}</div>
                )}

                {/* Gap Check Card inside Assistant Turn */}
                {!isUser &&
                  ((msg.captured_summary && msg.captured_summary.length > 0) ||
                    (msg.missing_summary && msg.missing_summary.length > 0)) && (
                    <div className="mt-3 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-950">
                      <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Gap Check Summary
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.captured_summary?.map((c, i) => (
                          <span
                            key={`cap-${i}`}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          >
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            {c}
                          </span>
                        ))}
                        {msg.missing_summary?.map((m, i) => (
                          <span
                            key={`mis-${i}`}
                            className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                          >
                            <AlertTriangle className="h-2.5 w-2.5" />
                            Missing: {m}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                {/* Mandatory Confirmation & Approval Gate Card */}
                {!isUser && (msg.requires_confirmation || msg.stage === "confirm_draft") && (
                  <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50/70 p-3 dark:border-blue-800 dark:bg-blue-950/40">
                    <div className="text-[11px] font-semibold text-blue-900 dark:text-blue-200">
                      Mandatory Review & Confirmation Gate
                    </div>
                    <p className="mt-0.5 text-[11px] text-blue-700 dark:text-blue-300">
                      Review the drafted sections, compliance matrix, BOM, and slides before finalizing.
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <button
                        onClick={onApproveAndPreview}
                        className="glass-pill-btn inline-flex items-center gap-1 rounded-xl bg-blue-600/95 px-3 py-1.5 text-[11px] font-semibold text-white shadow-xs hover:bg-blue-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve & Preview Formats
                      </button>
                      <button
                        onClick={() => setInput("Refine proposal: ")}
                        className="glass-pill-btn inline-flex items-center gap-1 rounded-xl border border-blue-300/80 bg-white/80 px-2.5 py-1.5 text-[11px] font-medium text-blue-800 backdrop-blur-sm hover:bg-white dark:border-blue-700/80 dark:bg-slate-900/80 dark:text-blue-200 dark:hover:bg-slate-900"
                      >
                        Refine via Chat
                      </button>
                      <button
                        onClick={onEditManually}
                        className="glass-pill-btn inline-flex items-center gap-1 rounded-xl border border-slate-300/80 bg-white/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 backdrop-blur-sm hover:bg-white dark:border-slate-700/80 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:bg-slate-900"
                      >
                        <SlidersHorizontal className="h-3 w-3" />
                        Add / Edit Manually
                      </button>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5 border-t border-blue-200/70 pt-2 dark:border-blue-800/60">
                      {(
                        [
                          ["word", "Preview Word Document (.docx)"],
                          ["excel", "Preview Excel (.xlsx)"],
                          ["ppt", "Preview PowerPoint (.pptx)"],
                          ["pdf", "Preview PDF"],
                        ] as const
                      ).map(([tabId, label]) => (
                        <button
                          key={tabId}
                          onClick={() => onPreviewFormat(tabId, label)}
                          className="glass-pill-btn rounded-lg border border-blue-200/80 bg-white/75 px-2.5 py-1 text-[10.5px] font-medium text-blue-700 backdrop-blur-sm hover:bg-blue-50/90 dark:border-blue-800/80 dark:bg-slate-900/75 dark:text-blue-300 dark:hover:bg-slate-800"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Quick-Reply Chips on latest assistant turn */}
                {!isUser && idx === messages.length - 1 && msg.quick_replies && msg.quick_replies.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {msg.quick_replies.map((qr, qIdx) => (
                      <button
                        key={qIdx}
                        disabled={isSending}
                        onClick={() => onSendMessage(qr)}
                        className="glass-pill-btn rounded-full border border-slate-300/80 bg-white/75 px-3 py-1 text-[11px] font-medium text-slate-700 backdrop-blur-md hover:border-blue-400 hover:bg-blue-50/85 hover:text-blue-700 dark:border-slate-700/80 dark:bg-slate-800/75 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:bg-slate-800"
                      >
                        {qr}
                      </button>
                    ))}
                  </div>
                )}

                {/* Per-message Provider & Token Badge */}
                {!isUser && msg.token_usage && (
                  <div
                    className="mt-2.5 flex items-center justify-end text-[10px] text-slate-400"
                    title={`Provider: ${msg.token_usage.powered_by || "AI"} | Model: ${msg.token_usage.model} | Input: ${msg.token_usage.input_tokens} | Output: ${msg.token_usage.output_tokens}`}
                  >
                    <span className="inline-flex items-center gap-1 rounded-md bg-white/80 px-2 py-0.5 font-medium text-slate-500 ring-1 ring-slate-200/80 dark:bg-slate-950 dark:text-slate-400 dark:ring-slate-800">
                      <Sparkles className="h-2.5 w-2.5 text-indigo-500" />
                      {msg.token_usage.powered_by || msg.token_usage.model || "AI"} • {msg.token_usage.total_tokens.toLocaleString()} tokens
                    </span>
                  </div>
                )}
              </div>

              {/* Hover Message Actions */}
              <div className="mt-1 flex items-center gap-1 px-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(msg.content);
                    setCopiedId(msg.id);
                    setTimeout(() => setCopiedId(null), 1500);
                  }}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                >
                  {copiedId === msg.id ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                  Copy
                </button>
                {isUser && (
                  <button
                    onClick={() => {
                      setEditingMsgIdx(idx);
                      setEditingText(msg.content);
                    }}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                  >
                    <Edit3 className="h-3 w-3" />
                    Edit
                  </button>
                )}
                {!isUser && (
                  <button
                    onClick={() => onRegenerate(idx)}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Regenerate
                  </button>
                )}
                <button
                  onClick={() => onForkFromMessage(idx)}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                >
                  <GitBranch className="h-3 w-3" />
                  Fork
                </button>
              </div>
            </div>
          );
        })}

        {isSending && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
            <span>QuoteLine AI is engineering your response...</span>
          </div>
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Composer */}
      <div className="relative border-t border-slate-200 bg-white px-3 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] dark:border-slate-800 dark:bg-slate-950">
        {showSlashMenu && filteredSlash.length > 0 && (
          <div className="absolute bottom-full left-3 right-3 mb-2 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Power Commands
            </div>
            {filteredSlash.map((item) => (
              <button
                key={item.cmd}
                onClick={() => {
                  setInput("");
                  onSlashCommand(item.cmd);
                }}
                className="flex min-h-[38px] w-full flex-col items-start justify-between gap-0.5 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 sm:flex-row sm:items-center dark:hover:bg-slate-800"
              >
                <span className="font-semibold text-blue-600 dark:text-blue-400">{item.cmd}</span>
                <span className="text-[11px] text-slate-500">{item.desc}</span>
              </button>
            ))}
          </div>
        )}

        {uploadedRfqName && (
          <div className="mb-2 inline-flex max-w-full items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
            <FileText className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">RFQ Context Active: {uploadedRfqName}</span>
          </div>
        )}

        {messages.length > 0 && (
          <div className="no-scrollbar mb-2 flex items-center gap-1.5 overflow-x-auto whitespace-nowrap sm:flex-wrap">
            {(
              [
                ["word", "Preview Word Document (.docx)"],
                ["excel", "Preview Excel (.xlsx)"],
                ["ppt", "Preview PowerPoint (.pptx)"],
                ["pdf", "Preview PDF"],
              ] as const
            ).map(([tabId, label]) => (
              <button
                key={tabId}
                disabled={isSending}
                onClick={() => onPreviewFormat(tabId, label)}
                className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10.5px] font-medium text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-2 focus-within:border-blue-500 focus-within:bg-white dark:border-slate-800 dark:bg-slate-900 dark:focus-within:bg-slate-900">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-xl p-2 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 sm:min-h-0 sm:min-w-0 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            title="Upload RFQ (.pdf, .xlsx, .docx, .txt, .md)"
          >
            <Paperclip className="h-4 w-4" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.xlsx,.xlsm,.docx,.txt,.md,.csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUploadRfq(f);
              e.target.value = "";
            }}
          />
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            rows={2}
            placeholder="Describe requirements, edit sections/slides, or type / for commands..."
            className="max-h-36 min-w-0 flex-1 resize-none bg-transparent py-1.5 text-base text-slate-900 outline-none placeholder:text-slate-400 sm:text-sm dark:text-white"
          />
          <button
            disabled={isSending || !input.trim()}
            onClick={handleSubmit}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white transition hover:bg-slate-800 disabled:opacity-40 sm:h-8 sm:w-8 dark:bg-blue-600 dark:hover:bg-blue-700"
            aria-label="Send message"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
