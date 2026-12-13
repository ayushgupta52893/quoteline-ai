"use client";

import React from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ExternalLink,
  Globe,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { ClientResearchResult, HeatmapDimension, ProposalData } from "@/types/proposal";

interface ReadinessHeatmapProps {
  proposal: ProposalData;
  clientResearch: ClientResearchResult | null;
  onResolveGap: (dim: HeatmapDimension) => void;
  onToggleWinTheme: (id: string) => void;
  onRunResearch: () => void;
}

export default function ReadinessHeatmap({
  proposal,
  clientResearch,
  onResolveGap,
  onToggleWinTheme,
  onRunResearch,
}: ReadinessHeatmapProps) {
  const totalClauses = proposal.compliance_matrix.length;
  const compliantCount = proposal.compliance_matrix.filter((c) => c.status === "Compliant").length;
  const complianceRate = totalClauses > 0 ? Math.round((compliantCount / totalClauses) * 100) : 0;

  const openClarifications =
    proposal.clarifications_required.length +
    proposal.compliance_matrix.filter((c) => c.status === "Clarification Required").length;

  const bomSubtotal = proposal.bom_items.reduce((acc, it) => acc + Number(it.qty || 0) * Number(it.unit_cost || 0), 0);
  const contAmt = bomSubtotal * (Number(proposal.contingency_percent || 0) / 100);
  const taxAmt = (bomSubtotal + contAmt) * (Number(proposal.tax_rate_percent || 0) / 100);
  const grandTotal = bomSubtotal + contAmt + taxAmt;

  const cellClasses = (score: number) => {
    if (score >= 75) {
      return "border-emerald-200 bg-emerald-50/80 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200";
    }
    if (score >= 40) {
      return "border-amber-200 bg-amber-50/80 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200";
    }
    return "border-rose-200 bg-rose-50/80 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200";
  };

  return (
    <div className="space-y-4 p-3 sm:space-y-5 sm:p-5">
      {/* KPI Scorecards */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-2 sm:gap-3 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs sm:p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-slate-500">
            <span className="truncate">Overall Readiness</span>
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-blue-600" />
          </div>
          <div className="mt-1.5 text-xl font-bold text-slate-900 sm:text-2xl dark:text-white">
            {proposal.readiness_score}%
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-blue-600 transition-all"
              style={{ width: `${proposal.readiness_score}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs sm:p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-slate-500">
            <span className="truncate">Compliance Rate</span>
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
          </div>
          <div className="mt-1.5 text-xl font-bold text-slate-900 sm:text-2xl dark:text-white">
            {complianceRate}%
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {compliantCount} of {totalClauses || 0} clauses compliant
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs sm:p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-slate-500">
            <span className="truncate">Open Clarifications</span>
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
          </div>
          <div className="mt-1.5 text-xl font-bold text-slate-900 sm:text-2xl dark:text-white">
            {openClarifications}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Tagged [CLARIFICATION REQUIRED]
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs sm:p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-slate-500">
            <span className="truncate">Estimated Deal Value</span>
            <TrendingUp className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
          </div>
          <div className="mt-1.5 break-words text-lg font-bold text-slate-900 sm:text-2xl dark:text-white">
            {proposal.identity.currency} {grandTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {proposal.bom_items.length} BOM line items
          </div>
        </div>
      </div>

      {/* 6-Dimension Visual Gap Heatmap */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs sm:p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              6-Dimension Requirement Gap Heatmap
            </h3>
            <p className="text-[11px] text-slate-500">
              Click any red or amber cell to ask QuoteLine AI to resolve missing specifications immediately.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-medium sm:gap-2">
            <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-emerald-800">
              ≥75% Ready
            </span>
            <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-amber-800">
              40–74% Partial
            </span>
            <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-2 py-0.5 text-rose-800">
              &lt;40% Gap
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {proposal.heatmap.map((dim) => (
            <button
              key={dim.key}
              onClick={() => onResolveGap(dim)}
              className={`rounded-xl border p-3 text-left transition hover:shadow-md sm:p-3.5 ${cellClasses(dim.score)}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold sm:text-[13px]">{dim.label}</span>
                <span className="shrink-0 rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-bold text-slate-900">
                  {dim.score}%
                </span>
              </div>
              {dim.captured_fields.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {dim.captured_fields.slice(0, 3).map((f, i) => (
                    <span key={i} className="max-w-full break-words rounded bg-white/70 px-1.5 py-0.5 text-[10px] text-slate-800">
                      ✓ {f}
                    </span>
                  ))}
                </div>
              )}
              {dim.missing_fields.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {dim.missing_fields.slice(0, 3).map((m, i) => (
                    <span key={i} className="max-w-full break-words rounded bg-black/5 px-1.5 py-0.5 text-[10px] font-medium">
                      ? {m}
                    </span>
                  ))}
                </div>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Client Intelligence Brief */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs sm:p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Globe className={`h-4 w-4 ${clientResearch?.grounded === false ? "text-amber-600" : "text-emerald-600"}`} />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Client Intelligence & Win Themes
            </h3>
            {clientResearch && clientResearch.grounded === false && (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-900/60 dark:text-amber-300">
                {clientResearch.research_mode_label || "AI Knowledge Brief - link billing for live web search"}
              </span>
            )}
          </div>
          {proposal.identity.client_name && (
            <button
              onClick={onRunResearch}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {clientResearch ? "Refresh Live Search" : `Research ${proposal.identity.client_name}`}
            </button>
          )}
        </div>

        {!clientResearch ? (
          <p className="mt-2 text-xs text-slate-500">
            Mention a client organization in chat (or set it in Document Identity) to trigger Gemini + Google Search Grounding for plant footprint, capex priorities, supplier standards, and Win Themes.
          </p>
        ) : (
          <div className="mt-3 space-y-3 text-xs">
            <p className="leading-relaxed text-slate-700 dark:text-slate-300">{clientResearch.overview}</p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {clientResearch.strategic_priorities.length > 0 && (
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
                  <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Strategic Priorities & Capex
                  </div>
                  <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                    {clientResearch.strategic_priorities.map((p, i) => (
                      <li key={i}>• {p}</li>
                    ))}
                  </ul>
                </div>
              )}
              {clientResearch.supplier_standards.length > 0 && (
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
                  <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Supplier Quality & ESG Standards
                  </div>
                  <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                    {clientResearch.supplier_standards.map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {clientResearch.win_themes.length > 0 && (
              <div>
                <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Tailored Win Themes (Toggle to weave into Executive Summary & Word/PDF Exports)
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {clientResearch.win_themes.map((wt) => (
                    <button
                      key={wt.id}
                      onClick={() => onToggleWinTheme(wt.id)}
                      className={`rounded-xl border p-2.5 text-left transition ${
                        wt.enabled
                          ? "border-emerald-300 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-950/30"
                          : "border-slate-200 bg-slate-50 opacity-60 dark:border-slate-800 dark:bg-slate-950"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold text-slate-900 dark:text-white">
                        <span>{wt.title}</span>
                        <Check className={`h-3.5 w-3.5 text-emerald-600 ${wt.enabled ? "opacity-100" : "opacity-20"}`} />
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">{wt.description}</p>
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
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:underline dark:border-slate-800 dark:bg-slate-950 dark:text-blue-400"
                  >
                    <ExternalLink className="h-3 w-3" />
                    {src.title}
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
