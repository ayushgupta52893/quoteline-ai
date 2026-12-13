"use client";

import React, { useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Compass, Sparkles, X } from "lucide-react";

interface TourStep {
  title: string;
  subtitle: string;
  description: string;
  highlight: string;
}

const QUICK_STEPS: TourStep[] = [
  {
    title: "1. Pick Industry Mode or Load a Sample",
    subtitle: "Zero-Friction Setup",
    description:
      "Switch dynamically between Tool Design (NAAMS, RPS, GD&T, Gage R&R), Robotics (ISO 10218-2, OLP, PROFINET), Hybrid Turnkey, or any Custom Industry — or launch a 1-click sample scenario.",
    highlight: "Top Command Bar + Sample Scenarios",
  },
  {
    title: "2. Adaptive Discovery & Live Search Grounding",
    subtitle: "Conversational Copilot",
    description:
      "Upload an RFQ (.pdf, .xlsx, .docx) or chat naturally. QuoteLine AI asks only 2-3 smart questions per turn and automatically runs Google Search Grounding for live client intelligence & Win Themes.",
    highlight: "Left Split Pane — AI Copilot",
  },
  {
    title: "3. Confirm, Preview All 4 Formats & Export",
    subtitle: "Human-in-the-Loop Engineering Studio",
    description:
      "Review the Readiness Heatmap, refine any Word section, Excel BOM/Compliance cell, or PowerPoint slide inline, and download genuine .docx, .xlsx, .pptx, and .pdf deliverables.",
    highlight: "Right Split Pane — 5-Tab Studio",
  },
];

const FULL_STEPS: TourStep[] = [
  {
    title: "1. Zero-Friction Onboarding & Identity",
    subtitle: "No Login Wall • Watermark & Backup Controls",
    description:
      "Set your Sender Organization, Client Name, Proposal Ref #, and Confidentiality Stamp in the Top Bar. Export or restore your entire workspace anytime via local JSON backup.",
    highlight: "Top Command Bar",
  },
  {
    title: "2. Adaptive 6-Dimension Discovery",
    subtitle: "ChatGPT / Gemini Ergonomics + RFQ Parsing",
    description:
      "Drop any .pdf, .xlsx, or .docx RFQ to auto-extract captured vs. missing requirements. Use 1-click quick-reply chips or /slash commands (/research, /draft, /audit, /export, /remember).",
    highlight: "AI Copilot Composer",
  },
  {
    title: "3. Live Google Search Grounding",
    subtitle: "Verified Citations & Tailored Win Themes",
    description:
      "As soon as a client is identified, Gemini queries Google Search to surface plant footprints, EV/capex priorities, supplier standards, and clickable verified URLs.",
    highlight: "Client Intelligence Card",
  },
  {
    title: "4. Mandatory Review & Confirmation Gate",
    subtitle: "Zero Hallucination Integrity",
    description:
      "Missing specifications are explicitly flagged [CLARIFICATION REQUIRED] across the proposal and Compliance Matrix. QuoteLine AI always pauses for your confirmation before showcase or export.",
    highlight: "Confirmation Gate Card",
  },
  {
    title: "5. Pixel-Faithful Multi-Format Previews",
    subtitle: "Word • Excel (Live Formulas) • 16:9 PowerPoint • PDF",
    description:
      "Inspect and edit every deliverable inline—or ask the copilot to modify Slide 4 or add a 5% contingency—and watch Excel totals and Readiness scores recalculate live.",
    highlight: "5-Tab Engineering Studio",
  },
  {
    title: "6. Native Downloads & Self-Learning Memory",
    subtitle: "Finalize & Teach QuoteLine AI",
    description:
      "Download formatted .docx, .xlsx, .pptx, and .pdf files, then click 'Finalize & Teach QuoteLine AI' to extract reusable rules scoped by client, industry, or writing style.",
    highlight: "PDF & Export Hub + Memory Drawer",
  },
];

interface GuidedTourModalProps {
  open: boolean;
  mode: "quick" | "full";
  onChangeMode: (mode: "quick" | "full") => void;
  onClose: () => void;
}

export default function GuidedTourModal({ open, mode, onChangeMode, onClose }: GuidedTourModalProps) {
  const [idx, setIdx] = useState(0);
  if (!open) return null;

  const steps = mode === "quick" ? QUICK_STEPS : FULL_STEPS;
  const safeIdx = Math.min(idx, steps.length - 1);
  const current = steps[safeIdx];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-xs sm:p-4">
      <div className="max-h-[90dvh] w-[95vw] max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl sm:w-full dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5 sm:px-5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span className="text-sm font-semibold text-slate-900 dark:text-white">
              Welcome to QuoteLine AI
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-[11px] dark:bg-slate-800">
              <button
                onClick={() => {
                  onChangeMode("quick");
                  setIdx(0);
                }}
                className={`rounded-md px-2 py-1 font-medium ${
                  mode === "quick" ? "bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white" : "text-slate-500"
                }`}
              >
                Quick (3)
              </button>
              <button
                onClick={() => {
                  onChangeMode("full");
                  setIdx(0);
                }}
                className={`rounded-md px-2 py-1 font-medium ${
                  mode === "full" ? "bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white" : "text-slate-500"
                }`}
              >
                Full (6)
              </button>
            </div>
            <button
              onClick={onClose}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 sm:min-h-0 sm:min-w-0 dark:hover:bg-slate-800"
              aria-label="Close tour"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
            <Sparkles className="h-3 w-3" />
            {current.subtitle}
          </div>
          <h3 className="mt-3 text-lg font-bold text-slate-900 dark:text-white">{current.title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {current.description}
          </p>
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
            <span className="font-semibold text-slate-900 dark:text-white">Where to look: </span>
            {current.highlight}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1.5">
              {steps.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setIdx(i)}
                  className={`h-2 rounded-full transition-all ${
                    i === safeIdx ? "w-6 bg-blue-600" : "w-2 bg-slate-300 dark:bg-slate-700"
                  }`}
                />
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={onClose}
                className="min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Skip & Start
              </button>
              {safeIdx > 0 && (
                <button
                  onClick={() => setIdx(safeIdx - 1)}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back
                </button>
              )}
              {safeIdx < steps.length - 1 ? (
                <button
                  onClick={() => setIdx(safeIdx + 1)}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
                >
                  Next
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  onClick={onClose}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Start Building
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
