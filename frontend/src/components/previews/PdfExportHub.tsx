"use client";

import React, { useState } from "react";
import {
  Brain,
  Check,
  Copy,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Loader2,
  Presentation,
  Printer,
} from "lucide-react";
import {
  ArchitectureDiagramSvg,
  BomCostChartSvg,
  GanttTimelineSvg,
} from "@/components/visuals/EngineeringVisuals";
import { ClientResearchResult, ProposalData } from "@/types/proposal";
import BrandLogo from "@/components/BrandLogo";

interface PdfExportHubProps {
  proposal: ProposalData;
  clientResearch: ClientResearchResult | null;
  onChange: (updated: ProposalData) => void;
  onDownload: (format: "docx" | "xlsx" | "pptx" | "pdf") => Promise<void>;
  onFinalizeAndTeach: () => Promise<void>;
  isLearning: boolean;
  recentlyUpdated?: boolean;
}

export default function PdfExportHub({
  proposal,
  clientResearch,
  onChange,
  onDownload,
  onFinalizeAndTeach,
  isLearning,
  recentlyUpdated = false,
}: PdfExportHubProps) {
  const [busyFmt, setBusyFmt] = useState<string | null>(null);
  const [copiedMd, setCopiedMd] = useState(false);

  const showWatermark = proposal.identity.watermark_opacity > 0;

  const subtotal = proposal.bom_items.reduce((acc, it) => acc + Number(it.qty || 0) * Number(it.unit_cost || 0), 0);
  const contAmt = subtotal * (Number(proposal.contingency_percent || 0) / 100);
  const taxAmt = (subtotal + contAmt) * (Number(proposal.tax_rate_percent || 0) / 100);
  const grandTotal = subtotal + contAmt + taxAmt;
  const compliantCount = proposal.compliance_matrix.filter((c) => c.status === "Compliant").length;
  const compliancePct = proposal.compliance_matrix.length
    ? Math.round((compliantCount / proposal.compliance_matrix.length) * 100)
    : 0;

  const triggerDownload = async (fmt: "docx" | "xlsx" | "pptx" | "pdf") => {
    setBusyFmt(fmt);
    try {
      await onDownload(fmt);
    } finally {
      setBusyFmt(null);
    }
  };

  const toggleWatermark = () => {
    onChange({
      ...proposal,
      identity: {
        ...proposal.identity,
        watermark_opacity: showWatermark ? 0 : 0.12,
      },
    });
  };

  const copyMarkdown = () => {
    const lines: string[] = [
      `# ${proposal.title}`,
      `**Client:** ${proposal.identity.client_name || "TBD"} | **Ref:** ${proposal.identity.proposal_ref} | **Status:** ${proposal.identity.watermark_text}`,
      "",
      "## Executive Summary",
      proposal.executive_summary,
      "",
      ...proposal.word_sections.flatMap((s) => [`## ${s.number} ${s.title}`, s.content, s.callout ? `> **Note:** ${s.callout}` : "", ""]),
      "## Assumptions",
      ...proposal.assumptions.map((a) => `- ${a}`),
      "",
      "## Exclusions",
      ...proposal.exclusions.map((e) => `- ${e}`),
    ];
    navigator.clipboard.writeText(lines.join("\n"));
    setCopiedMd(true);
    setTimeout(() => setCopiedMd(false), 1800);
  };

  return (
    <div className="space-y-4 bg-slate-200/70 p-3 sm:space-y-5 sm:p-6 dark:bg-slate-950">
      {/* Export Action Bar + Confidentiality Watermark Toggle */}
      <div className="mx-auto max-w-[794px] rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Native Binary Export & Self-Learning Hub
            </h3>
            <p className="text-[11px] text-slate-500">
              Embeds generated engineering visuals into corporate .docx, .xlsx, .pptx, and .pdf deliverables.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={toggleWatermark}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                showWatermark
                  ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
                  : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              }`}
              title="Toggle Confidentiality Watermark overlay"
            >
              {showWatermark ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              Watermark: {showWatermark ? "ON" : "OFF"}
            </button>
            <button
              disabled={isLearning}
              onClick={() => void onFinalizeAndTeach()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-purple-700 disabled:opacity-50"
            >
              {isLearning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Brain className="h-3.5 w-3.5" />}
              Finalize & Teach QuoteLine AI
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
          {(
            [
              ["docx", "Word (.docx)", FileText, "bg-blue-600 hover:bg-blue-700"],
              ["xlsx", "Excel (.xlsx)", FileSpreadsheet, "bg-emerald-600 hover:bg-emerald-700"],
              ["pptx", "PowerPoint (.pptx)", Presentation, "bg-amber-600 hover:bg-amber-700"],
              ["pdf", "PDF (.pdf)", Printer, "bg-rose-600 hover:bg-rose-700"],
            ] as const
          ).map(([fmt, label, Icon, cls]) => (
            <button
              key={fmt}
              disabled={busyFmt !== null}
              onClick={() => void triggerDownload(fmt)}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold text-white shadow-xs transition disabled:opacity-50 ${cls}`}
            >
              {busyFmt === fmt ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Icon className="h-3.5 w-3.5" />}
              {label}
            </button>
          ))}

          <button
            onClick={copyMarkdown}
            className="col-span-2 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 sm:col-span-1 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {copiedMd ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedMd ? "Copied!" : "Copy Markdown"}
          </button>
        </div>
      </div>

      {/* Print-Accurate PDF Preview Sheet */}
      <div
        className={`relative mx-auto max-w-[794px] overflow-hidden rounded-xl border bg-white p-4 text-slate-900 shadow-lg transition-all duration-500 sm:p-8 lg:p-10 ${
          recentlyUpdated ? "border-rose-400 ring-2 ring-rose-300/60" : "border-slate-300"
        }`}
      >
        {showWatermark && (
          <div
            className="pointer-events-none absolute inset-0 flex items-center justify-center select-none"
            style={{ opacity: proposal.identity.watermark_opacity }}
          >
            <span className="-rotate-35 text-4xl font-black tracking-widest text-rose-700 uppercase">
              {proposal.identity.watermark_text || "CONFIDENTIAL — DRAFT"}
            </span>
          </div>
        )}

        <div className="relative z-10 space-y-6">
          {/* Header Banner */}
          <div className="flex items-center justify-between border-b border-slate-200 pb-2 text-[10px] text-slate-500">
            <div className="flex items-center gap-2">
              <BrandLogo variant="mark" size="xs" forceLight />
              <span>
                {proposal.identity.sender_company} | Ref: {proposal.identity.proposal_ref}
              </span>
            </div>
            <span className="font-bold text-rose-700">
              {showWatermark ? proposal.identity.watermark_text : "STANDARD ISSUE"}
            </span>
          </div>

          <div>
            <h1 className="text-xl font-bold text-slate-900">{proposal.title}</h1>
            <p className="mt-1 text-xs text-slate-500">
              Prepared for {proposal.identity.client_name || "Client Organization"} • {proposal.identity.date_str}
            </p>
          </div>

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-center">
              <div className="text-base font-bold text-slate-900">{proposal.readiness_score}%</div>
              <div className="text-[10px] text-slate-500">Readiness</div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-center">
              <div className="text-base font-bold text-emerald-700">{compliancePct}%</div>
              <div className="text-[10px] text-slate-500">Compliance</div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-center">
              <div className="text-base font-bold text-blue-700">
                {proposal.identity.currency} {grandTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </div>
              <div className="text-[10px] text-slate-500">Grand Total</div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-center">
              <div className="text-base font-bold text-slate-900">{proposal.milestones.length}</div>
              <div className="text-[10px] text-slate-500">Delivery Phases</div>
            </div>
          </div>

          <div>
            <h2 className="text-sm font-bold text-slate-900">Executive Summary</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-700">{proposal.executive_summary}</p>
            {clientResearch && clientResearch.win_themes.some((w) => w.enabled) && (
              <ul className="mt-2 list-disc pl-5 text-xs text-slate-700">
                {clientResearch.win_themes
                  .filter((w) => w.enabled)
                  .map((w) => (
                    <li key={w.id}>
                      <strong>{w.title}:</strong> {w.description}
                    </li>
                  ))}
              </ul>
            )}
          </div>

          {proposal.word_sections.map((sec) => (
            <div key={sec.id} className="border-t border-slate-100 pt-3">
              <h3 className="text-xs font-bold text-slate-900">
                {sec.number} {sec.title}
              </h3>
              <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-slate-700">{sec.content}</p>
            </div>
          ))}

          {/* Embedded Visuals matching PDF export */}
          <ArchitectureDiagramSvg proposal={proposal} />
          <BomCostChartSvg proposal={proposal} />
          <GanttTimelineSvg proposal={proposal} />

          {/* Sign-Off Block */}
          <div className="mt-8 border-t border-slate-300 pt-5">
            <div className="text-xs font-bold text-slate-900">Commercial Sign-Off & Authorization</div>
            <div className="mt-3 grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-2 sm:gap-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="font-semibold">For {proposal.identity.sender_company}</div>
                <div className="mt-6 border-t border-slate-300 pt-1 text-slate-500">Signature / Name / Date</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="font-semibold">For {proposal.identity.client_name || "Client Organization"}</div>
                <div className="mt-6 border-t border-slate-300 pt-1 text-slate-500">Signature / Name / Date</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
