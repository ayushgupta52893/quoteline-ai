"use client";

import React, { useRef, useState } from "react";
import {
  BookOpen,
  Brain,
  CheckCircle2,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { MemoryRule, PlaybookCatalogItem, ReferenceDocumentItem } from "@/types/proposal";

interface LearningHubModalProps {
  open: boolean;
  onClose: () => void;
  catalog: PlaybookCatalogItem[];
  documents: ReferenceDocumentItem[];
  memories: MemoryRule[];
  researchingSlug: string | null;
  uploadingDoc: boolean;
  onResearchIndustry: (item: PlaybookCatalogItem) => Promise<void>;
  onStartPlaybookProposal: (item: PlaybookCatalogItem) => void;
  onUploadDocument: (payload: {
    file: File;
    industry_slug: string;
    doc_category: "standard" | "whitepaper" | "spec_guide" | "template";
    scope: "global_public" | "thread_only";
  }) => Promise<void>;
  onDeleteDocument: (docId: string) => Promise<void>;
  onDeleteMemory: (memId: string) => Promise<void>;
}

export default function LearningHubModal({
  open,
  onClose,
  catalog,
  documents,
  memories,
  researchingSlug,
  uploadingDoc,
  onResearchIndustry,
  onStartPlaybookProposal,
  onUploadDocument,
  onDeleteDocument,
  onDeleteMemory,
}: LearningHubModalProps) {
  const [tab, setTab] = useState<"playbooks" | "rag" | "rules">("playbooks");
  const [expandedSlug, setExpandedSlug] = useState<string | null>(null);
  const [selectedIndustrySlug, setSelectedIndustrySlug] = useState("general");
  const [docCategory, setDocCategory] = useState<"standard" | "whitepaper" | "spec_guide" | "template">("standard");
  const [docScope, setDocScope] = useState<"global_public" | "thread_only">("global_public");
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const lttsItems = catalog.filter((c) => c.group_entity === "LTTS");
  const lntItems = catalog.filter((c) => c.group_entity === "L&T");
  const customItems = catalog.filter((c) => c.group_entity === "Custom");

  const handleFile = async (f: File) => {
    await onUploadDocument({
      file: f,
      industry_slug: selectedIndustrySlug,
      doc_category: docCategory,
      scope: docScope,
    });
  };

  const renderGroup = (title: string, items: PlaybookCatalogItem[]) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-2.5">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{title}</div>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {items.map((item) => {
            const isBusy = researchingSlug === item.slug;
            const isExpanded = expandedSlug === item.slug;
            return (
              <div
                key={item.slug}
                className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-950"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">{item.name}</span>
                      {item.researched ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          <CheckCircle2 className="h-2.5 w-2.5" />
                          Researched
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                          Not Researched
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{item.segment}</p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    disabled={isBusy}
                    onClick={() => void onResearchIndustry(item)}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-3 py-1.5 text-[11px] font-semibold text-purple-700 hover:bg-purple-100 disabled:opacity-50 sm:min-h-0 sm:px-2.5 sm:py-1 dark:border-purple-800 dark:bg-purple-950/50 dark:text-purple-300"
                  >
                    {isBusy ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : item.researched ? (
                      <RefreshCw className="h-3 w-3" />
                    ) : (
                      <Globe className="h-3 w-3" />
                    )}
                    {item.researched ? "Refresh" : "Auto-Research Now"}
                  </button>

                  <button
                    onClick={() => onStartPlaybookProposal(item)}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 sm:min-h-0 sm:px-2.5 sm:py-1 dark:bg-blue-600 dark:hover:bg-blue-700"
                  >
                    <Play className="h-3 w-3" />
                    Start Proposal
                  </button>

                  {item.researched && (
                    <button
                      onClick={() => setExpandedSlug(isExpanded ? null : item.slug)}
                      className="ml-auto min-h-[36px] text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      {isExpanded ? "Hide Playbook" : `Standards (${item.standards.length})`}
                    </button>
                  )}
                </div>

                {isExpanded && item.researched && (
                  <div className="mt-3 space-y-2 border-t border-slate-100 pt-2.5 text-[11px] dark:border-slate-800">
                    {item.standards.length > 0 && (
                      <div>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">Standards: </span>
                        <span className="text-slate-600 dark:text-slate-400">{item.standards.join(" • ")}</span>
                      </div>
                    )}
                    {item.win_themes.length > 0 && (
                      <div>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">Win Themes: </span>
                        <span className="text-slate-600 dark:text-slate-400">
                          {item.win_themes.map((w) => w.title).join(" • ")}
                        </span>
                      </div>
                    )}
                    {item.sources.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {item.sources.map((s, idx) => (
                          <a
                            key={idx}
                            href={s.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] text-blue-600 hover:underline dark:text-blue-400"
                          >
                            <ExternalLink className="h-2.5 w-2.5" />
                            {s.title}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs">
      <div className="flex h-dvh max-h-[100dvh] w-[95vw] max-w-3xl flex-col overflow-hidden border-l border-slate-200 bg-slate-50 pb-[env(safe-area-inset-bottom)] shadow-2xl sm:w-full dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-5 sm:py-4 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-purple-600 text-white">
              <Brain className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                AI Self-Learning Hub
              </h2>
              <p className="truncate text-[11px] text-slate-500">
                Web-grounded LTTS & L&T Playbooks • Standards RAG Ingestion • Edit Feedback Rules
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 sm:min-h-0 sm:min-w-0 dark:hover:bg-slate-800"
            aria-label="Close Learning Hub"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 3 Tabs */}
        <div className="no-scrollbar flex gap-1 overflow-x-auto whitespace-nowrap border-b border-slate-200 bg-white px-3 py-2 sm:px-5 dark:border-slate-800 dark:bg-slate-950">
          {(
            [
              ["playbooks", `LTTS & L&T Playbooks (${catalog.filter((c) => c.researched).length}/${catalog.length})`, Globe],
              ["rag", `Standards & Whitepapers (${documents.length})`, BookOpen],
              ["rules", `Learned Rules (${memories.length})`, Sparkles],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition sm:min-h-0 ${
                tab === id
                  ? "bg-purple-600 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5">
          {tab === "playbooks" && (
            <div className="space-y-6">
              {renderGroup("LTTS Engineering Verticals", lttsItems)}
              {renderGroup("L&T EPC & Heavy Engineering Verticals", lntItems)}
              {renderGroup("Auto-Learned Custom Verticals", customItems)}
            </div>
          )}

          {tab === "rag" && (
            <div className="space-y-5">
              {/* Zero-Leakage Reminder */}
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <span className="font-semibold">Zero-Leakage Policy:</span> Upload public standards &amp; non-NDA reference docs only (e.g., ISO/IEC excerpts, public design guides, whitepapers).
                </div>
              </div>

              {/* Upload Controls & Dropzone */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
                <div className="mb-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div>
                    <label className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      Target Vertical / Industry
                    </label>
                    <select
                      value={selectedIndustrySlug}
                      onChange={(e) => setSelectedIndustrySlug(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-base outline-none sm:py-1.5 sm:text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="general">General (All Industries)</option>
                      <option value="robotics">Robotics</option>
                      <option value="tool_design">Tool Design</option>
                      <option value="hybrid">Hybrid Turnkey</option>
                      {catalog.map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {c.group_entity}: {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      Document Category
                    </label>
                    <select
                      value={docCategory}
                      onChange={(e) => setDocCategory(e.target.value as typeof docCategory)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-base outline-none sm:py-1.5 sm:text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="standard">Standard</option>
                      <option value="whitepaper">Whitepaper</option>
                      <option value="spec_guide">Spec Guide</option>
                      <option value="template">Template</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      Knowledge Scope
                    </label>
                    <select
                      value={docScope}
                      onChange={(e) => setDocScope(e.target.value as typeof docScope)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-base outline-none sm:py-1.5 sm:text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="global_public">Global Public Knowledge</option>
                      <option value="thread_only">Thread / Vertical Specific</option>
                    </select>
                  </div>
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    const f = e.dataTransfer.files?.[0];
                    if (f) void handleFile(f);
                  }}
                  className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition ${
                    dragOver
                      ? "border-purple-500 bg-purple-50/50 dark:bg-purple-950/30"
                      : "border-slate-300 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-900/50"
                  }`}
                >
                  {uploadingDoc ? (
                    <div className="flex items-center gap-2 text-xs font-medium text-purple-700 dark:text-purple-300">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Chunking & indexing document into SQLite RAG store...
                    </div>
                  ) : (
                    <>
                      <Upload className="h-6 w-6 text-purple-600" />
                      <p className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
                        Drag &amp; drop a public `.pdf`, `.docx`, `.txt`, or `.md` standard
                      </p>
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        className="mt-3 min-h-[40px] rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-700"
                      >
                        Browse File
                      </button>
                    </>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.txt,.md"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleFile(f);
                      e.target.value = "";
                    }}
                  />
                </div>
              </div>

              {/* Indexed Documents Table */}
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
                <div className="border-b border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-100">
                  Indexed Reference Documents ({documents.length})
                </div>
                {documents.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-400">
                    No reference documents indexed yet.
                  </p>
                ) : (
                  <div className="w-full overflow-x-auto">
                    <table className="w-full min-w-[500px] border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 text-left text-[10px] font-semibold uppercase text-slate-500 dark:bg-slate-900">
                          <th className="px-3 py-2">Document</th>
                          <th className="px-3 py-2">Industry</th>
                          <th className="px-3 py-2">Category</th>
                          <th className="px-3 py-2 text-right">Chunks</th>
                          <th className="px-3 py-2" />
                        </tr>
                      </thead>
                      <tbody>
                        {documents.map((d) => (
                          <tr key={d.id} className="border-t border-slate-100 dark:border-slate-800">
                            <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-100">
                              <span className="inline-flex items-center gap-1.5">
                                <FileText className="h-3.5 w-3.5 text-purple-600" />
                                {d.filename}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-slate-500">{d.industry_slug}</td>
                            <td className="px-3 py-2">
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium dark:bg-slate-800">
                                {d.doc_category}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-semibold">{d.chunk_count}</td>
                            <td className="px-3 py-2 text-right">
                              <button
                                onClick={() => void onDeleteDocument(d.id)}
                                className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                                title="Delete indexed document"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "rules" && (
            <div className="space-y-2.5">
              {memories.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-400 dark:border-slate-800 dark:bg-slate-950">
                  No learned rules stored yet. Edit any preview section and click &ldquo;Save &amp; Teach AI&rdquo; to build persistent rules.
                </div>
              ) : (
                memories.map((rule) => (
                  <div
                    key={rule.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className="rounded-full bg-purple-100 px-2 py-0.5 font-semibold text-purple-700 dark:bg-purple-950 dark:text-purple-300">
                          {rule.source_type || rule.source || "manual"}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {rule.category}
                        </span>
                        {(rule.industry_slug || rule.industry_mode) && (
                          <span className="text-slate-400">
                            Vertical: {rule.industry_slug || rule.industry_mode}
                          </span>
                        )}
                        <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          Applied {rule.times_applied || 0}×
                        </span>
                      </div>
                      <p className="leading-relaxed text-slate-800 dark:text-slate-100">{rule.rule_text}</p>
                    </div>
                    <button
                      onClick={() => void onDeleteMemory(rule.id)}
                      className="shrink-0 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                      title="Delete rule"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
