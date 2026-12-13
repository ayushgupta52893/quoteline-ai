"use client";

import React, { useState } from "react";
import { Brain, Check, Edit2, Plus, Trash2, X } from "lucide-react";
import { IndustryMode, MemoryCategory, MemoryRule } from "@/types/proposal";

interface MemoryDrawerProps {
  open: boolean;
  memories: MemoryRule[];
  activeClient: string;
  activeIndustry: IndustryMode;
  onClose: () => void;
  onCreate: (payload: {
    category: MemoryCategory;
    scope: "client" | "industry" | "style" | "global";
    client_name: string;
    industry_mode: string;
    rule_text: string;
  }) => Promise<void>;
  onUpdate: (id: string, rule_text: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export default function MemoryDrawer({
  open,
  memories,
  activeClient,
  activeIndustry,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
}: MemoryDrawerProps) {
  const [category, setCategory] = useState<MemoryCategory>("Industry Standard");
  const [ruleText, setRuleText] = useState("");
  const [clientInput, setClientInput] = useState(activeClient || "");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const groups: MemoryCategory[] = ["Client-Specific", "Industry Standard", "Writing Style"];

  const handleAdd = async () => {
    if (!ruleText.trim()) return;
    setBusy(true);
    try {
      const scope =
        category === "Client-Specific"
          ? "client"
          : category === "Industry Standard"
          ? "industry"
          : "style";
      await onCreate({
        category,
        scope,
        client_name: category === "Client-Specific" ? clientInput.trim() || activeClient : "",
        industry_mode: category === "Industry Standard" ? activeIndustry : "",
        rule_text: ruleText.trim(),
      });
      setRuleText("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/40 backdrop-blur-xs">
      <div className="flex h-dvh max-h-[100dvh] w-[95vw] max-w-md flex-col overflow-y-auto border-l border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:w-full dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-5 sm:py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Brain className="h-4 w-4 text-purple-600 dark:text-purple-400" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Scoped Procedural Memory
              </h3>
              <p className="text-[11px] text-slate-500">
                Injected automatically into future drafts matching client or industry
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg p-1 text-slate-400 hover:bg-slate-100 sm:min-h-0 sm:min-w-0 dark:hover:bg-slate-800"
            aria-label="Close memory drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Add New Rule Form */}
        <div className="border-b border-slate-200 bg-slate-50/70 p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-950/50">
          <div className="flex flex-wrap gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as MemoryCategory)}
              className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-base outline-none sm:min-h-0 sm:text-xs dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="Client-Specific">Client-Specific</option>
              <option value="Industry Standard">Industry Standard</option>
              <option value="Writing Style">Writing Style</option>
            </select>
            {category === "Client-Specific" && (
              <input
                value={clientInput}
                onChange={(e) => setClientInput(e.target.value)}
                placeholder="Client name..."
                className="min-w-[140px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-base outline-none sm:text-xs dark:border-slate-700 dark:bg-slate-900"
              />
            )}
          </div>
          <div className="mt-2 flex gap-2">
            <input
              value={ruleText}
              onChange={(e) => setRuleText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleAdd();
              }}
              placeholder="e.g., Always default to FANUC R-2000iC robots and exclude civil foundations"
              className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-base outline-none focus:border-purple-500 sm:text-xs dark:border-slate-700 dark:bg-slate-900"
            />
            <button
              disabled={busy || !ruleText.trim()}
              onClick={() => void handleAdd()}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl bg-purple-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
        </div>

        {/* Grouped Rules */}
        <div className="flex-1 space-y-5 overflow-y-auto p-4">
          {groups.map((grp) => {
            const items = memories.filter((m) => m.category === grp);
            return (
              <div key={grp}>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {grp}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {items.length}
                  </span>
                </div>
                {items.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-slate-400 dark:border-slate-800">
                    No rules saved under {grp}.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {items.map((rule) => (
                      <div
                        key={rule.id}
                        className="rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-2xs dark:border-slate-800 dark:bg-slate-950"
                      >
                        <div className="mb-1 flex items-center justify-between text-[10px] text-slate-400">
                          <span>
                            {rule.client_name
                              ? `Client: ${rule.client_name}`
                              : rule.industry_mode
                              ? `Industry: ${rule.industry_mode}`
                              : "Global Rule"}{" "}
                            • {rule.source}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => {
                                setEditingId(rule.id);
                                setEditingText(rule.rule_text);
                              }}
                              className="rounded p-1 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                            >
                              <Edit2 className="h-3 w-3" />
                            </button>
                            <button
                              onClick={() => void onDelete(rule.id)}
                              className="rounded p-1 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                        {editingId === rule.id ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              className="flex-1 rounded-lg border border-purple-400 bg-white px-2 py-1 text-base outline-none sm:text-xs dark:bg-slate-900"
                            />
                            <button
                              onClick={async () => {
                                if (editingText.trim()) {
                                  await onUpdate(rule.id, editingText.trim());
                                }
                                setEditingId(null);
                              }}
                              className="rounded-lg bg-emerald-600 p-1.5 text-white"
                            >
                              <Check className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <p className="leading-relaxed text-slate-700 dark:text-slate-200">{rule.rule_text}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
