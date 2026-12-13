"use client";

import React, { useRef, useState } from "react";
import { Brain, ChevronLeft, ChevronRight, Loader2, Plus } from "lucide-react";
import {
  ArchitectureDiagramSvg,
  BomCostChartSvg,
  GanttTimelineSvg,
} from "@/components/visuals/EngineeringVisuals";
import { ProposalData, SlideData, SlideVisualType } from "@/types/proposal";

interface PptPreviewProps {
  proposal: ProposalData;
  onChange: (updated: ProposalData) => void;
  onSaveAndTeach?: (sectionName: string, originalText: string, editedText: string) => Promise<void>;
  recentlyUpdated?: boolean;
}

function resolveSlideVisual(slide: SlideData): SlideVisualType {
  if (slide.visual_type && slide.visual_type !== "none") {
    return slide.visual_type;
  }
  const lay = (slide.layout || "").toLowerCase();
  if (lay === "kpis") return "kpi_cards";
  if (lay === "diagram" || lay === "architecture") return "cell_architecture";
  if (lay === "matrix" || lay === "compliance") return "compliance_grid";
  if (lay === "gantt" || lay === "timeline") return "gantt_timeline";
  if (lay === "chart" || lay === "commercial") return "bom_breakdown";

  // Fallback keyword matching for older saved threads
  const corpus = `${slide.title} ${slide.subtitle} ${slide.bullets.join(" ")}`.toLowerCase();
  if (/(executive|win theme|kpi|oee|jph|overview|performance)/.test(corpus)) return "kpi_cards";
  if (/(architecture|cell|robot|tooling|eoat|fixture|plc)/.test(corpus)) return "cell_architecture";
  if (/(compliance|safety|iso|standard|quality|gd&t|matrix)/.test(corpus)) return "compliance_grid";
  if (/(schedule|milestone|timeline|gantt|t0|fat|sat|sop|weeks)/.test(corpus)) return "gantt_timeline";
  if (/(commercial|bom|cost|pricing|budget|investment|capex)/.test(corpus)) return "bom_breakdown";
  return "none";
}

function getLayoutBadge(slide: SlideData, visual: SlideVisualType): string {
  if (slide.layout === "cover" || slide.layout === "title") return "COVER";
  if (visual === "kpi_cards") return "KPI";
  if (visual === "cell_architecture") return "DIAGRAM";
  if (visual === "compliance_grid") return "MATRIX";
  if (visual === "gantt_timeline") return "GANTT";
  if (visual === "bom_breakdown") return "CHART";
  return "SUMMARY";
}

export default function PptPreview({
  proposal,
  onChange,
  onSaveAndTeach,
  recentlyUpdated = false,
}: PptPreviewProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [teachingSlide, setTeachingSlide] = useState(false);
  const slideSnapshotRef = useRef<Record<string, string>>({});
  const slides = proposal.slides;
  const safeIdx = Math.min(activeIdx, Math.max(0, slides.length - 1));
  const activeSlide: SlideData | undefined = slides[safeIdx];

  const updateSlide = (id: string, patch: Partial<SlideData>) => {
    onChange({
      ...proposal,
      slides: proposal.slides.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  };

  const addSlide = () => {
    const nextNum = slides.length + 1;
    const newSlide: SlideData = {
      id: `sl-${Date.now()}`,
      slide_number: nextNum,
      title: "Key Engineering Highlights & Next Steps",
      subtitle: proposal.identity.client_name || "Executive Deck",
      layout: "summary",
      visual_type: "none",
      bullets: ["Key technical differentiator", "Schedule & quality assurance highlight"],
      kpis: [],
      speaker_notes: "Presenter talking points.",
    };
    onChange({ ...proposal, slides: [...slides, newSlide] });
    setActiveIdx(slides.length);
  };

  const counts = {
    Compliant: proposal.compliance_matrix.filter((c) => c.status === "Compliant").length,
    Partial: proposal.compliance_matrix.filter((c) => c.status === "Partial").length,
    Deviation: proposal.compliance_matrix.filter((c) => c.status === "Deviation").length,
    "Clarification Req.": proposal.compliance_matrix.filter((c) => c.status === "Clarification Required").length,
  };

  const subtotal = proposal.bom_items.reduce((acc, it) => acc + Number(it.qty || 0) * Number(it.unit_cost || 0), 0);
  const contAmt = subtotal * (Number(proposal.contingency_percent || 0) / 100);
  const taxAmt = (subtotal + contAmt) * (Number(proposal.tax_rate_percent || 0) / 100);
  const grandTotal = subtotal + contAmt + taxAmt;
  const compliantPct = proposal.compliance_matrix.length
    ? Math.round((counts.Compliant / proposal.compliance_matrix.length) * 100)
    : 0;

  if (!activeSlide) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <p className="text-xs text-slate-500">
          No executive presentation slides drafted yet. Click &ldquo;Draft Proposal Now&rdquo; or add a slide.
        </p>
        <button
          onClick={addSlide}
          className="mt-3 inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-blue-600"
        >
          <Plus className="h-3.5 w-3.5" />
          Add First Slide
        </button>
      </div>
    );
  }

  const activeVisual = resolveSlideVisual(activeSlide);
  const isCover = activeSlide.layout === "cover" || activeSlide.layout === "title";
  const hasTwoColumnVisual = !isCover && activeVisual !== "none";

  const derivedKpis =
    activeSlide.kpis.length > 0
      ? activeSlide.kpis.slice(0, 4)
      : [
          { label: "Proposal Readiness", value: `${proposal.readiness_score}%` },
          { label: "Compliance Rate", value: `${compliantPct}%` },
          { label: "Delivery Phases", value: `${proposal.milestones.length || 5}` },
          {
            label: `Total (${proposal.identity.currency})`,
            value: grandTotal > 0 ? grandTotal.toLocaleString(undefined, { maximumFractionDigits: 0 }) : "Budgetary",
          },
        ];

  return (
    <div className="flex h-full flex-col bg-slate-100 p-3 sm:p-4 dark:bg-slate-950">
      {/* Toolbar */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            disabled={safeIdx === 0}
            onClick={() => setActiveIdx(safeIdx - 1)}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="max-w-[210px] truncate text-xs font-semibold text-slate-700 sm:max-w-none dark:text-slate-200">
            Slide {safeIdx + 1} of {slides.length} — {activeSlide.title}
          </span>
          <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
            {getLayoutBadge(activeSlide, activeVisual)}
          </span>
          <button
            disabled={safeIdx >= slides.length - 1}
            onClick={() => setActiveIdx(safeIdx + 1)}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onSaveAndTeach && (
            <button
              disabled={teachingSlide}
              onClick={async () => {
                const currentText = JSON.stringify({
                  title: activeSlide.title,
                  bullets: activeSlide.bullets,
                  speaker_notes: activeSlide.speaker_notes,
                });
                const orig = slideSnapshotRef.current[activeSlide.id] ?? currentText;
                setTeachingSlide(true);
                try {
                  await onSaveAndTeach(`Slide ${safeIdx + 1}: ${activeSlide.title}`, orig, currentText);
                  slideSnapshotRef.current[activeSlide.id] = currentText;
                } finally {
                  setTeachingSlide(false);
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1.5 text-xs font-semibold text-purple-700 hover:bg-purple-100 disabled:opacity-50 dark:border-purple-800 dark:bg-purple-950/60 dark:text-purple-300"
            >
              {teachingSlide ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Brain className="h-3.5 w-3.5" />}
              Save &amp; Teach AI
            </button>
          )}
          <button
            onClick={addSlide}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Slide
          </button>
        </div>
      </div>

      {/* 16:9 Widescreen Slide Canvas */}
      <div className="mx-auto w-full max-w-5xl">
        <div
          className={`relative min-h-[260px] w-full overflow-hidden rounded-2xl border shadow-xl transition-all duration-500 md:aspect-video ${
            recentlyUpdated ? "ring-2 ring-amber-400/70" : ""
          } ${
            isCover ? "border-slate-800 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-900"
          }`}
        >
          {isCover ? (
            <div className="flex h-full flex-col justify-center p-5 sm:p-8 md:p-10">
              <div className="text-xs font-bold tracking-widest text-rose-300 uppercase">
                {proposal.identity.watermark_text}
              </div>
              <input
                value={activeSlide.title}
                onChange={(e) => updateSlide(activeSlide.id, { title: e.target.value })}
                className="mt-3 w-full bg-transparent text-xl font-bold text-white outline-none sm:text-2xl md:text-3xl"
              />
              <input
                value={activeSlide.subtitle}
                onChange={(e) => updateSlide(activeSlide.id, { subtitle: e.target.value })}
                className="mt-2 w-full bg-transparent text-base text-blue-300 outline-none sm:text-sm"
              />
              <div className="mt-6 flex flex-wrap gap-2">
                {activeSlide.bullets.map((b, i) => (
                  <span key={i} className="rounded-full bg-white/10 px-3 py-1 text-xs text-slate-200">
                    {b}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex h-full flex-col">
              {/* Navy Slide Header Band */}
              <div className="flex items-center justify-between gap-2 bg-slate-900 px-4 py-2.5 text-white sm:px-6 sm:py-3.5">
                <div className="min-w-0 flex-1">
                  <input
                    value={activeSlide.title}
                    onChange={(e) => updateSlide(activeSlide.id, { title: e.target.value })}
                    className="w-full bg-transparent text-base font-bold outline-none sm:text-lg"
                  />
                  <input
                    value={activeSlide.subtitle}
                    onChange={(e) => updateSlide(activeSlide.id, { subtitle: e.target.value })}
                    className="w-full bg-transparent text-xs text-blue-300 outline-none sm:text-[11px]"
                  />
                </div>
                <span className="shrink-0 text-[10px] font-bold text-rose-300">{proposal.identity.watermark_text}</span>
              </div>

              {/* Slide Body: 2-Column (45% Bullets / 55% Visual) or Single-Column Summary */}
              <div className="flex-1 overflow-y-auto p-3.5 sm:p-5">
                {hasTwoColumnVisual ? (
                  <div className="flex h-full flex-col gap-4 md:flex-row md:items-start">
                    {/* Left 45%: Editable Bullet Highlights */}
                    <div className="w-full space-y-2.5 md:w-[45%]">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Key Takeaways
                      </div>
                      {activeSlide.bullets.map((b, i) => (
                        <div key={i} className="flex items-start gap-2 rounded-lg bg-slate-50/80 px-2.5 py-2 text-xs text-slate-800">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
                          <textarea
                            value={b}
                            rows={2}
                            onChange={(e) => {
                              const next = [...activeSlide.bullets];
                              next[i] = e.target.value;
                              updateSlide(activeSlide.id, { bullets: next });
                            }}
                            className="w-full resize-none bg-transparent leading-snug outline-none focus:bg-blue-50/40"
                          />
                        </div>
                      ))}
                    </div>

                    {/* Right 55%: Live Data-Driven Visual */}
                    <div className="w-full md:w-[55%]">
                      {activeVisual === "kpi_cards" && (
                        <div className="grid grid-cols-2 gap-3">
                          {derivedKpis.map((kpi, i) => (
                            <div
                              key={i}
                              className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-center shadow-2xs"
                            >
                              <div className="text-2xl font-bold text-blue-700">{kpi.value}</div>
                              <div className="mt-1 text-[11px] font-semibold text-slate-600">{kpi.label}</div>
                            </div>
                          ))}
                        </div>
                      )}

                      {activeVisual === "cell_architecture" && <ArchitectureDiagramSvg proposal={proposal} />}

                      {activeVisual === "compliance_grid" && (
                        <div className="space-y-3">
                          <div className="grid grid-cols-2 gap-2.5">
                            {Object.entries(counts).map(([k, v]) => (
                              <div key={k} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
                                <div className="text-xl font-bold text-slate-900">{v}</div>
                                <div className="text-[10.5px] font-medium text-slate-500">{k}</div>
                              </div>
                            ))}
                          </div>
                          {proposal.compliance_matrix.length > 0 && (
                            <div className="rounded-xl border border-slate-200 bg-white p-2.5 text-[10.5px]">
                              {proposal.compliance_matrix.slice(0, 4).map((row) => (
                                <div key={row.id} className="flex items-center justify-between border-b border-slate-100 py-1 last:border-none">
                                  <span className="truncate pr-2 font-medium text-slate-700">
                                    {row.clause_id}: {row.requirement}
                                  </span>
                                  <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-700">
                                    {row.status}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {activeVisual === "gantt_timeline" && <GanttTimelineSvg proposal={proposal} />}

                      {activeVisual === "bom_breakdown" && <BomCostChartSvg proposal={proposal} />}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {activeSlide.bullets.map((b, i) => (
                      <div key={i} className="flex items-start gap-2 text-xs text-slate-800">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
                        <input
                          value={b}
                          onChange={(e) => {
                            const next = [...activeSlide.bullets];
                            next[i] = e.target.value;
                            updateSlide(activeSlide.id, { bullets: next });
                          }}
                          className="w-full bg-transparent outline-none focus:bg-blue-50/40"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="border-t border-slate-200 px-6 py-2 text-[10px] text-slate-400">
                {proposal.identity.sender_company} • {proposal.identity.client_name || "Client"} • {proposal.identity.proposal_ref} • Slide {safeIdx + 1}
              </div>
            </div>
          )}
        </div>

        {/* Descriptive Thumbnail Rail */}
        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
          {slides.map((sl, i) => {
            const vis = resolveSlideVisual(sl);
            const badge = getLayoutBadge(sl, vis);
            return (
              <button
                key={sl.id}
                onClick={() => setActiveIdx(i)}
                className={`w-48 shrink-0 rounded-xl border p-2.5 text-left transition ${
                  i === safeIdx
                    ? "border-blue-600 bg-white shadow-sm dark:bg-slate-900"
                    : "border-slate-200 bg-white/60 hover:bg-white dark:border-slate-800 dark:bg-slate-900/50"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-semibold text-slate-400">#{i + 1}</span>
                  <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[9px] font-bold text-blue-700 uppercase dark:bg-blue-950 dark:text-blue-300">
                    {badge}
                  </span>
                </div>
                <div className="mt-1 truncate text-[11px] font-semibold text-slate-800 dark:text-slate-100" title={sl.title}>
                  {sl.title}
                </div>
              </button>
            );
          })}
        </div>

        {/* Speaker Notes */}
        <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Speaker Notes (Editable)
          </div>
          <textarea
            value={activeSlide.speaker_notes}
            onChange={(e) => updateSlide(activeSlide.id, { speaker_notes: e.target.value })}
            rows={2}
            className="mt-1 w-full bg-transparent text-base text-slate-700 outline-none sm:text-xs dark:text-slate-200"
          />
        </div>
      </div>
    </div>
  );
}
