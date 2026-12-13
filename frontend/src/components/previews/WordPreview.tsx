"use client";

import React, { useRef, useState } from "react";
import { AlertTriangle, Brain, Info, Loader2, Plus, Trash2 } from "lucide-react";
import { ArchitectureDiagramSvg, GanttTimelineSvg } from "@/components/visuals/EngineeringVisuals";
import { ClientResearchResult, ProposalData, WordSection } from "@/types/proposal";
import BrandLogo from "@/components/BrandLogo";

interface WordPreviewProps {
  proposal: ProposalData;
  clientResearch: ClientResearchResult | null;
  onChange: (updated: ProposalData) => void;
  onSaveAndTeach?: (sectionName: string, originalText: string, editedText: string) => Promise<void>;
  recentlyUpdated?: boolean;
}

export default function WordPreview({
  proposal,
  clientResearch,
  onChange,
  onSaveAndTeach,
  recentlyUpdated = false,
}: WordPreviewProps) {
  const { identity } = proposal;
  const originalSnapshotRef = useRef<Record<string, string>>({});
  const [teachingId, setTeachingId] = useState<string | null>(null);

  const updateSection = (id: string, patch: Partial<WordSection>) => {
    onChange({
      ...proposal,
      word_sections: proposal.word_sections.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  };

  const addSection = () => {
    const nextNum = `${proposal.word_sections.length + 1}.0`;
    const newSec: WordSection = {
      id: `sec-${Date.now()}`,
      number: nextNum,
      title: "Additional Technical Appendix",
      content: "Click to edit technical details, specifications, or commercial clauses.",
      callout: null,
      callout_type: "info",
    };
    onChange({
      ...proposal,
      word_sections: [...proposal.word_sections, newSec],
    });
  };

  const deleteSection = (id: string) => {
    onChange({
      ...proposal,
      word_sections: proposal.word_sections.filter((s) => s.id !== id),
    });
  };

  const enabledThemes = clientResearch?.win_themes.filter((w) => w.enabled) || [];
  const subtotal = proposal.bom_items.reduce((acc, it) => acc + Number(it.qty || 0) * Number(it.unit_cost || 0), 0);
  const contAmt = subtotal * (Number(proposal.contingency_percent || 0) / 100);
  const taxAmt = (subtotal + contAmt) * (Number(proposal.tax_rate_percent || 0) / 100);
  const grandTotal = subtotal + contAmt + taxAmt;

  return (
    <div className="space-y-5 bg-slate-200/70 p-3 sm:space-y-6 sm:p-6 dark:bg-slate-950">
      <div className="mx-auto flex max-w-[794px] flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
          Paginated A4 Editorial Preview — Click any title or paragraph to edit inline
        </span>
        <button
          onClick={addSection}
          className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Section
        </button>
      </div>

      {/* A4 Cover Page & Executive Summary */}
      <div
        className={`relative mx-auto max-w-[794px] overflow-hidden rounded-xl border bg-white p-4 text-slate-900 shadow-lg transition-all duration-500 sm:p-8 lg:p-10 ${
          recentlyUpdated ? "border-blue-500 ring-2 ring-blue-400/50" : "border-slate-300"
        }`}
      >
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center select-none"
          style={{ opacity: identity.watermark_opacity }}
        >
          <span className="-rotate-35 text-4xl font-black tracking-widest text-rose-700 uppercase">
            {identity.watermark_text || "CONFIDENTIAL — DRAFT"}
          </span>
        </div>

        <div className="relative z-10">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3 text-[11px] text-slate-500">
            <div className="flex items-center gap-2">
              <BrandLogo variant="mark" size="xs" forceLight />
              <span className="font-semibold text-slate-800">{identity.sender_company}</span>
            </div>
            <span className="font-bold text-rose-700">{identity.watermark_text}</span>
          </div>

          <div className="mt-8">
            <div className="text-xs font-bold uppercase tracking-widest text-blue-700">
              Technical & Commercial Engineering Proposal
            </div>
            <input
              value={proposal.title}
              onChange={(e) => onChange({ ...proposal, title: e.target.value })}
              className="mt-2 w-full border-b border-transparent bg-transparent text-xl font-bold text-slate-900 outline-none focus:border-blue-400 sm:text-2xl"
            />
            <p className="mt-2 text-sm text-slate-500">
              Prepared for <span className="font-semibold text-slate-800">{identity.client_name || "[CLARIFICATION REQUIRED]"}</span>{" "}
              • Ref: {identity.proposal_ref} • {identity.date_str}
            </p>
          </div>

          {/* Dynamic Table of Contents */}
          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Table of Contents
            </div>
            <div className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
              <a href="#exec-summary" className="text-xs font-medium text-slate-700 hover:text-blue-700 hover:underline">
                0.0 Executive Summary & Win Themes
              </a>
              {proposal.word_sections.map((s) => (
                <a
                  key={s.id}
                  href={`#${s.id}`}
                  className="text-xs text-slate-700 hover:text-blue-700 hover:underline"
                >
                  {s.number} {s.title}
                </a>
              ))}
              <a href="#arch-diagram" className="text-xs text-slate-700 hover:text-blue-700 hover:underline">
                A.1 System & Cell Architecture Diagram
              </a>
              {proposal.compliance_matrix.length > 0 && (
                <a href="#word-compliance" className="text-xs text-slate-700 hover:text-blue-700 hover:underline">
                  A.2 Compliance & Standards Matrix ({proposal.compliance_matrix.length})
                </a>
              )}
              {proposal.bom_items.length > 0 && (
                <a href="#word-bom" className="text-xs text-slate-700 hover:text-blue-700 hover:underline">
                  A.3 Commercial BOM & Schedule
                </a>
              )}
            </div>
          </div>

          {/* Executive Summary */}
          <div id="exec-summary" className="mt-7">
            <h2 className="text-base font-bold text-slate-900">Executive Summary</h2>
            <textarea
              value={proposal.executive_summary}
              onChange={(e) => onChange({ ...proposal, executive_summary: e.target.value })}
              rows={4}
              className="mt-2 w-full rounded-lg border border-transparent bg-transparent p-1 text-base leading-relaxed text-slate-700 outline-none focus:border-blue-300 focus:bg-blue-50/20 sm:text-xs"
            />
          </div>

          {enabledThemes.length > 0 && (
            <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/50 p-4">
              <div className="text-xs font-bold text-blue-900">Client-Aligned Win Themes</div>
              <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
                {enabledThemes.map((wt) => (
                  <li key={wt.id}>
                    <span className="font-semibold text-slate-900">{wt.title}:</span> {wt.description}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* A4 Body, Diagrams & Embedded Engineering Tables */}
      <div
        className={`relative mx-auto max-w-[794px] overflow-hidden rounded-xl border bg-white p-4 text-slate-900 shadow-lg transition-all duration-500 sm:p-8 lg:p-10 ${
          recentlyUpdated ? "border-blue-500 ring-2 ring-blue-400/50" : "border-slate-300"
        }`}
      >
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center select-none"
          style={{ opacity: identity.watermark_opacity }}
        >
          <span className="-rotate-35 text-4xl font-black tracking-widest text-rose-700 uppercase">
            {identity.watermark_text || "CONFIDENTIAL — DRAFT"}
          </span>
        </div>

        <div className="relative z-10 space-y-7">
          {proposal.word_sections.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              No proposal sections drafted yet. Click &ldquo;Draft Proposal Now&rdquo; in chat or &ldquo;Add Section&rdquo; above.
            </p>
          ) : (
            proposal.word_sections.map((sec) => (
              <section key={sec.id} id={sec.id} className="group border-b border-slate-100 pb-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <input
                      value={sec.number}
                      onChange={(e) => updateSection(sec.id, { number: e.target.value })}
                      className="w-14 shrink-0 rounded border border-transparent bg-transparent text-base font-bold text-blue-700 outline-none focus:border-blue-300 sm:w-12 sm:text-sm"
                    />
                    <input
                      value={sec.title}
                      onChange={(e) => updateSection(sec.id, { title: e.target.value })}
                      className="min-w-0 flex-1 rounded border border-transparent bg-transparent text-base font-bold text-slate-900 outline-none focus:border-blue-300"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    {onSaveAndTeach && (
                      <button
                        disabled={teachingId === sec.id}
                        onClick={async () => {
                          const orig = originalSnapshotRef.current[sec.id] ?? sec.content;
                          setTeachingId(sec.id);
                          try {
                            await onSaveAndTeach(`${sec.number} ${sec.title}`, orig, `${sec.title}\n${sec.content}`);
                            originalSnapshotRef.current[sec.id] = sec.content;
                          } finally {
                            setTeachingId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-purple-200 bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-purple-700 opacity-75 transition hover:bg-purple-100 hover:opacity-100 group-hover:opacity-100"
                        title="Extract generalized rule from this edit and teach QuoteLine AI"
                      >
                        {teachingId === sec.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Brain className="h-3 w-3" />
                        )}
                        Save &amp; Teach AI
                      </button>
                    )}
                    <button
                      onClick={() => deleteSection(sec.id)}
                      className="rounded p-1 text-slate-400 opacity-100 transition hover:bg-red-50 hover:text-red-600 lg:text-slate-300 lg:opacity-0 lg:group-hover:opacity-100"
                      title="Delete section"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <textarea
                  value={sec.content}
                  onFocus={() => {
                    if (!(sec.id in originalSnapshotRef.current)) {
                      originalSnapshotRef.current[sec.id] = sec.content;
                    }
                  }}
                  onChange={(e) => updateSection(sec.id, { content: e.target.value })}
                  rows={Math.max(3, Math.min(10, Math.ceil((sec.content || "").length / 95)))}
                  className="mt-2 w-full rounded-lg border border-transparent bg-transparent p-1.5 text-base leading-relaxed text-slate-700 outline-none focus:border-blue-300 focus:bg-blue-50/20 sm:text-xs"
                />

                {sec.callout && (
                  <div
                    className={`mt-2 flex items-start gap-2 rounded-lg border p-3 text-xs ${
                      sec.callout_type === "clarification"
                        ? "border-rose-200 bg-rose-50 text-rose-900"
                        : sec.callout_type === "warning"
                        ? "border-amber-200 bg-amber-50 text-amber-900"
                        : "border-slate-200 bg-slate-50 text-slate-700"
                    }`}
                  >
                    {sec.callout_type === "clarification" || sec.callout_type === "warning" ? (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    )}
                    <input
                      value={sec.callout}
                      onChange={(e) => updateSection(sec.id, { callout: e.target.value })}
                      className="w-full bg-transparent outline-none"
                    />
                  </div>
                )}
              </section>
            ))
          )}

          {/* Embedded Architecture Diagram */}
          <div id="arch-diagram" className="space-y-2">
            <h3 className="text-sm font-bold text-slate-900">System & Cell Architecture</h3>
            <ArchitectureDiagramSvg proposal={proposal} />
          </div>

          {/* Embedded Compliance Matrix Table */}
          {proposal.compliance_matrix.length > 0 && (
            <div id="word-compliance" className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900">Compliance & Standards Matrix</h3>
              <div className="w-full overflow-x-auto">
                <table className="w-full min-w-[520px] border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-900 text-left text-white">
                      <th className="border border-slate-700 px-2 py-1.5">Clause</th>
                      <th className="border border-slate-700 px-2 py-1.5">Category</th>
                      <th className="border border-slate-700 px-2 py-1.5">Requirement</th>
                      <th className="border border-slate-700 px-2 py-1.5">Status</th>
                      <th className="border border-slate-700 px-2 py-1.5">Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {proposal.compliance_matrix.map((row) => (
                      <tr key={row.id}>
                        <td className="border border-slate-200 px-2 py-1 font-mono">{row.clause_id}</td>
                        <td className="border border-slate-200 px-2 py-1">{row.category}</td>
                        <td className="border border-slate-200 px-2 py-1">{row.requirement}</td>
                        <td className="border border-slate-200 px-2 py-1 font-semibold">{row.status}</td>
                        <td className="border border-slate-200 px-2 py-1">{row.remarks}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Embedded Commercial BOM Summary */}
          {proposal.bom_items.length > 0 && (
            <div id="word-bom" className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900">
                BOM & Commercial Schedule ({identity.currency})
              </h3>
              <div className="w-full overflow-x-auto">
                <table className="w-full min-w-[520px] border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-900 text-left text-white">
                      <th className="border border-slate-700 px-2 py-1.5">#</th>
                      <th className="border border-slate-700 px-2 py-1.5">Item</th>
                      <th className="border border-slate-700 px-2 py-1.5">Qty</th>
                      <th className="border border-slate-700 px-2 py-1.5 text-right">Unit Cost</th>
                      <th className="border border-slate-700 px-2 py-1.5 text-right">Extended</th>
                    </tr>
                  </thead>
                  <tbody>
                    {proposal.bom_items.map((it) => (
                      <tr key={it.id}>
                        <td className="border border-slate-200 px-2 py-1 font-mono">{it.item_no}</td>
                        <td className="border border-slate-200 px-2 py-1">{it.item}</td>
                        <td className="border border-slate-200 px-2 py-1">
                          {it.qty} {it.unit}
                        </td>
                        <td className="border border-slate-200 px-2 py-1 text-right font-mono">
                          {it.unit_cost.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td className="border border-slate-200 px-2 py-1 text-right font-mono font-semibold">
                          {(it.qty * it.unit_cost).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50 font-bold">
                      <td colSpan={4} className="border border-slate-200 px-2 py-1.5 text-right">
                        Grand Total (incl. {proposal.contingency_percent}% Contingency & {proposal.tax_rate_percent}% Tax)
                      </td>
                      <td className="border border-slate-200 px-2 py-1.5 text-right font-mono text-blue-700">
                        {identity.currency} {grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Embedded Project Gantt Chart */}
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-slate-900">Project Schedule & Gantt Timeline</h3>
            <GanttTimelineSvg proposal={proposal} />
          </div>

          {/* Assumptions, Exclusions, Clarifications */}
          {(proposal.assumptions.length > 0 || proposal.exclusions.length > 0 || proposal.clarifications_required.length > 0) && (
            <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2">
              {proposal.assumptions.length > 0 && (
                <div className="rounded-lg bg-slate-50 p-3">
                  <div className="text-[11px] font-bold text-slate-900">Key Assumptions</div>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] text-slate-700">
                    {proposal.assumptions.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>
              )}
              {proposal.exclusions.length > 0 && (
                <div className="rounded-lg bg-slate-50 p-3">
                  <div className="text-[11px] font-bold text-slate-900">Explicit Exclusions</div>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] text-slate-700">
                    {proposal.exclusions.map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <div className="border-t border-slate-200 pt-3 text-center text-[10px] text-slate-400">
            {identity.watermark_text} • Prepared for {identity.client_name || "Client"} • {identity.sender_company}
          </div>
        </div>
      </div>
    </div>
  );
}
