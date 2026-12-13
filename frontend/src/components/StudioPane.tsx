"use client";

import React from "react";
import {
  Activity,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Loader2,
  Presentation,
  Printer,
} from "lucide-react";
import ReadinessHeatmap from "@/components/ReadinessHeatmap";
import WordPreview from "@/components/previews/WordPreview";
import ExcelPreview from "@/components/previews/ExcelPreview";
import PptPreview from "@/components/previews/PptPreview";
import PdfExportHub from "@/components/previews/PdfExportHub";
import {
  ClientResearchResult,
  HeatmapDimension,
  ProposalData,
  StudioTab,
} from "@/types/proposal";

interface StudioPaneProps {
  activeTab: StudioTab;
  onChangeTab: (tab: StudioTab) => void;
  proposal: ProposalData;
  clientResearch: ClientResearchResult | null;
  onUpdateProposal: (updated: ProposalData) => void;
  onResolveGap: (dim: HeatmapDimension) => void;
  onToggleWinTheme: (id: string) => void;
  onRunResearch: () => void;
  onDownload: (format: "docx" | "xlsx" | "pptx" | "pdf") => Promise<void>;
  onFinalizeAndTeach: () => Promise<void>;
  onSaveAndTeach?: (sectionName: string, originalText: string, editedText: string) => Promise<void>;
  isLearning: boolean;
  isSyncing?: boolean;
  recentlyUpdated?: boolean;
}

export default function StudioPane({
  activeTab,
  onChangeTab,
  proposal,
  clientResearch,
  onUpdateProposal,
  onResolveGap,
  onToggleWinTheme,
  onRunResearch,
  onDownload,
  onFinalizeAndTeach,
  onSaveAndTeach,
  isLearning,
  isSyncing = false,
  recentlyUpdated = false,
}: StudioPaneProps) {
  const tabs: Array<{ id: StudioTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "readiness", label: "Readiness & Heatmap", icon: Activity },
    { id: "word", label: "Word (.docx)", icon: FileText },
    { id: "excel", label: "Excel (.xlsx)", icon: FileSpreadsheet },
    { id: "ppt", label: "PowerPoint (.pptx)", icon: Presentation },
    { id: "pdf", label: "PDF & Export", icon: Printer },
  ];

  return (
    <div className="flex h-full flex-col bg-slate-50/70 dark:bg-slate-950">
      {/* Studio Tab Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 bg-white/75 px-3 py-2 backdrop-blur-xl dark:border-slate-800/70 dark:bg-slate-900/75">
        <div className="glass-tab-shell no-scrollbar flex items-center gap-1 overflow-x-auto whitespace-nowrap rounded-2xl p-1">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => onChangeTab(t.id)}
                className={`glass-pill-btn inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold ${
                  active
                    ? "bg-slate-900/95 text-white shadow-sm ring-1 ring-slate-900/10 dark:bg-blue-600/90 dark:ring-blue-400/30"
                    : "text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {isSyncing ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-blue-200/80 bg-blue-50/80 px-2.5 py-1 text-[11px] font-medium text-blue-700 backdrop-blur-md dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300">
            <Loader2 className="h-3 w-3 animate-spin" />
            Syncing live preview...
          </span>
        ) : recentlyUpdated ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200/80 bg-emerald-50/80 px-2.5 py-1 text-[11px] font-medium text-emerald-700 backdrop-blur-md dark:border-emerald-800/80 dark:bg-emerald-950/60 dark:text-emerald-300">
            <CheckCircle2 className="h-3 w-3" />
            Live Synced
          </span>
        ) : null}
      </div>

      {/* Tab Body */}
      <div key={activeTab} className="animate-panel-in flex-1 overflow-y-auto">
        {activeTab === "readiness" && (
          <ReadinessHeatmap
            proposal={proposal}
            clientResearch={clientResearch}
            onResolveGap={onResolveGap}
            onToggleWinTheme={onToggleWinTheme}
            onRunResearch={onRunResearch}
          />
        )}
        {activeTab === "word" && (
          <WordPreview
            proposal={proposal}
            clientResearch={clientResearch}
            onChange={onUpdateProposal}
            onSaveAndTeach={onSaveAndTeach}
            recentlyUpdated={recentlyUpdated}
          />
        )}
        {activeTab === "excel" && (
          <ExcelPreview
            proposal={proposal}
            onChange={onUpdateProposal}
            onSaveAndTeach={onSaveAndTeach}
            recentlyUpdated={recentlyUpdated}
          />
        )}
        {activeTab === "ppt" && (
          <PptPreview
            proposal={proposal}
            onChange={onUpdateProposal}
            onSaveAndTeach={onSaveAndTeach}
            recentlyUpdated={recentlyUpdated}
          />
        )}
        {activeTab === "pdf" && (
          <PdfExportHub
            proposal={proposal}
            clientResearch={clientResearch}
            onChange={onUpdateProposal}
            onDownload={onDownload}
            onFinalizeAndTeach={onFinalizeAndTeach}
            isLearning={isLearning}
            recentlyUpdated={recentlyUpdated}
          />
        )}
      </div>
    </div>
  );
}
