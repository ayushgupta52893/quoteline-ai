"use client";

import React, { useRef, useState } from "react";
import {
  Brain,
  Compass,
  Download,
  FileJson,
  Menu,
  Moon,
  MoreVertical,
  Plus,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
} from "lucide-react";
import { DocumentIdentity, IndustryMode } from "@/types/proposal";
import BrandLogo from "@/components/BrandLogo";

interface TopCommandBarProps {
  industryMode: IndustryMode;
  customIndustryName: string;
  onSelectIndustry: (mode: IndustryMode, customName?: string) => void;
  identity: DocumentIdentity;
  readinessScore: number;
  darkMode: boolean;
  onToggleTheme: () => void;
  onToggleSidebar: () => void;
  onOpenWatermark: () => void;
  onOpenReadiness: () => void;
  onOpenLearningHub: () => void;
  onStartTour: (mode: "quick" | "full") => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onReplaySplash?: () => void;
}

export default function TopCommandBar({
  industryMode,
  customIndustryName,
  onSelectIndustry,
  identity,
  readinessScore,
  darkMode,
  onToggleTheme,
  onToggleSidebar,
  onOpenWatermark,
  onOpenReadiness,
  onOpenLearningHub,
  onStartTour,
  onExportBackup,
  onImportBackup,
  onReplaySplash,
}: TopCommandBarProps) {
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customInput, setCustomInput] = useState(customIndustryName || "");
  const [showTourMenu, setShowTourMenu] = useState(false);
  const [showBackupMenu, setShowBackupMenu] = useState(false);
  const [showMobileOverflow, setShowMobileOverflow] = useState(false);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  const modes: Array<{ id: IndustryMode; label: string }> = [
    { id: "tool_design", label: "Tool Design" },
    { id: "robotics", label: "Robotics" },
    { id: "hybrid", label: "Hybrid" },
  ];

  const readinessTone =
    readinessScore >= 75
      ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
      : readinessScore >= 40
      ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800"
      : "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";

  const renderIndustryPills = (compact = false) => (
    <div className="glass-tab-shell flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl p-1">
      {modes.map((m) => {
        const active = industryMode === m.id;
        return (
          <button
            key={m.id}
            onClick={() => onSelectIndustry(m.id)}
            className={`glass-pill-btn shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium ${
              compact ? "min-h-[32px]" : ""
            } ${
              active
                ? "bg-white/95 text-slate-900 shadow-sm ring-1 ring-slate-200/80 dark:bg-slate-800/95 dark:text-white dark:ring-slate-700/80"
                : "text-slate-600 hover:bg-white/50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-200"
            }`}
          >
            {m.label}
          </button>
        );
      })}
      <button
        onClick={() => setShowCustomModal(true)}
        className={`glass-pill-btn inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
          compact ? "min-h-[32px]" : ""
        } ${
          industryMode === "custom"
            ? "bg-blue-600/95 text-white shadow-sm ring-1 ring-blue-500/40"
            : "text-slate-600 hover:bg-white/50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-200"
        }`}
      >
        <Plus className="h-3 w-3" />
        {industryMode === "custom" && customIndustryName ? customIndustryName : "Custom"}
      </button>
    </div>
  );

  return (
    <header className="relative z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl dark:border-slate-800/70 dark:bg-slate-900/80">
      {/* Main Row */}
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        {/* Left: Brand & Sidebar Toggle */}
        <div className="flex min-w-0 items-center gap-2">
          <button
            onClick={onToggleSidebar}
            className="glass-pill-btn flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg p-1.5 text-slate-600 hover:bg-white/90 hover:text-slate-900 lg:min-h-0 lg:min-w-0 dark:text-slate-300 dark:hover:bg-slate-800/90"
            title="Toggle sidebar"
            aria-label="Toggle sidebar"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={onReplaySplash}
              className="glass-pill-btn flex shrink-0 items-center justify-center rounded-xl border border-slate-200/70 bg-white/60 p-1 shadow-xs backdrop-blur-md hover:bg-white/90 dark:border-slate-700/70 dark:bg-slate-800/60 dark:hover:bg-slate-800/90"
              title="QuoteLine AI — Click to replay intro"
              aria-label="QuoteLine AI brand logo"
            >
              <BrandLogo variant="mark" size="sm" />
            </button>
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
                  QuoteLine <span className="text-blue-600 dark:text-sky-400">AI</span>
                </span>
                <span className="hidden lg:inline-flex items-center gap-1 rounded-full border border-emerald-200/80 bg-emerald-50/80 px-2 py-0.5 text-[10px] font-medium text-emerald-700 backdrop-blur-sm dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                  AI + Live Search Active
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Center (Desktop lg+): Industry Mode Switcher Pills */}
        <div className="hidden lg:flex">{renderIndustryPills(false)}</div>

        {/* Right (Mobile/Tablet < lg): Compact Action Bar & Overflow Menu */}
        <div className="flex shrink-0 items-center gap-1 lg:hidden">
          <button
            onClick={onOpenReadiness}
            className={`glass-pill-btn inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold backdrop-blur-md ${readinessTone}`}
            title="Open Readiness & Gap Heatmap"
          >
            <Sparkles className="h-3 w-3" />
            <span>{readinessScore}%</span>
          </button>

          <button
            onClick={onOpenLearningHub}
            className="glass-pill-btn flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-purple-200/80 bg-purple-50/80 text-purple-700 backdrop-blur-md hover:bg-purple-100/90 dark:border-purple-800/80 dark:bg-purple-950/60 dark:text-purple-300"
            title="Open AI Learning Hub"
            aria-label="Open AI Learning Hub"
          >
            <Brain className="h-4 w-4" />
          </button>

          <button
            onClick={onToggleTheme}
            className="glass-pill-btn flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200/80 bg-white/70 text-slate-600 backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-300"
            title="Toggle light/dark theme"
            aria-label="Toggle theme"
          >
            {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>

          <div className="relative">
            <button
              onClick={() => setShowMobileOverflow((v) => !v)}
              className="glass-pill-btn flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200/80 bg-white/70 text-slate-700 backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-200"
              title="More options"
              aria-label="More header actions"
            >
              <MoreVertical className="h-4 w-4" />
            </button>
            {showMobileOverflow && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowMobileOverflow(false)}
                />
                <div className="absolute right-0 z-50 mt-1.5 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="mb-1 flex items-center gap-1.5 rounded-lg bg-emerald-50/80 px-2.5 py-1.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                    AI + Live Search Active
                  </div>
                  <button
                    onClick={() => {
                      setShowMobileOverflow(false);
                      onOpenWatermark();
                    }}
                    className="flex min-h-[40px] w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <span className="truncate">Identity &amp; Watermark</span>
                  </button>
                  <button
                    onClick={() => {
                      setShowMobileOverflow(false);
                      onStartTour("quick");
                    }}
                    className="flex min-h-[40px] w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Compass className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                      Quick Tour
                    </span>
                    <span className="text-[10px] text-slate-400">3 steps</span>
                  </button>
                  <button
                    onClick={() => {
                      setShowMobileOverflow(false);
                      onStartTour("full");
                    }}
                    className="flex min-h-[40px] w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Compass className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                      Full Interactive Tour
                    </span>
                    <span className="text-[10px] text-slate-400">6 steps</span>
                  </button>
                  <button
                    onClick={() => {
                      setShowMobileOverflow(false);
                      onExportBackup();
                    }}
                    className="flex min-h-[40px] w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Download className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    Save JSON Backup
                  </button>
                  <button
                    onClick={() => {
                      setShowMobileOverflow(false);
                      backupInputRef.current?.click();
                    }}
                    className="flex min-h-[40px] w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Upload className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    Load JSON Backup
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right (Desktop lg+): Preserved Exact Desktop Controls */}
        <div className="hidden lg:flex items-center gap-1.5">
          <button
            onClick={onOpenWatermark}
            className="glass-pill-btn inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-white/70 px-2.5 py-1.5 text-xs font-medium text-slate-700 backdrop-blur-md hover:bg-white/95 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800"
            title="Configure sender, client, proposal ref & watermark"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span className="max-w-[130px] truncate">{identity.client_name || identity.sender_company}</span>
            <span className="rounded bg-slate-100/90 px-1.5 py-0.5 text-[10px] text-slate-500 dark:bg-slate-700/90 dark:text-slate-300">
              {identity.proposal_ref}
            </span>
          </button>

          <button
            onClick={onOpenReadiness}
            className={`glass-pill-btn inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold backdrop-blur-md ${readinessTone}`}
            title="Open Readiness & Gap Heatmap"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Readiness: {readinessScore}%</span>
          </button>

          <button
            onClick={onOpenLearningHub}
            className="glass-pill-btn inline-flex items-center gap-1.5 rounded-lg border border-purple-200/80 bg-purple-50/80 px-2.5 py-1.5 text-xs font-semibold text-purple-700 backdrop-blur-md hover:bg-purple-100/90 dark:border-purple-800/80 dark:bg-purple-950/60 dark:text-purple-300 dark:hover:bg-purple-900/70"
            title="Open AI Learning Hub (LTTS/L&T Playbooks, RAG Standards & Learned Rules)"
          >
            <Brain className="h-3.5 w-3.5" />
            <span>Learning Hub</span>
          </button>

          {/* Tour Dropdown */}
          <div className="relative">
            <button
              onClick={() => {
                setShowTourMenu((v) => !v);
                setShowBackupMenu(false);
              }}
              className="glass-pill-btn inline-flex items-center gap-1 rounded-lg border border-slate-200/80 bg-white/70 px-2.5 py-1.5 text-xs font-medium text-slate-700 backdrop-blur-md hover:bg-white/95 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Compass className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>Tour</span>
            </button>
            {showTourMenu && (
              <div className="absolute right-0 mt-1.5 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                <button
                  onClick={() => {
                    setShowTourMenu(false);
                    onStartTour("quick");
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <span className="font-medium">Quick Tour</span>
                  <span className="text-[10px] text-slate-400">3 steps</span>
                </button>
                <button
                  onClick={() => {
                    setShowTourMenu(false);
                    onStartTour("full");
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <span className="font-medium">Full Interactive Tour</span>
                  <span className="text-[10px] text-slate-400">6 steps</span>
                </button>
              </div>
            )}
          </div>

          {/* Backup Menu */}
          <div className="relative">
            <button
              onClick={() => {
                setShowBackupMenu((v) => !v);
                setShowTourMenu(false);
              }}
              className="glass-pill-btn inline-flex items-center gap-1 rounded-lg border border-slate-200/80 bg-white/70 px-2.5 py-1.5 text-xs font-medium text-slate-700 backdrop-blur-md hover:bg-white/95 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800"
              title="Save or Load Workspace JSON Backup"
            >
              <FileJson className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              <span>Backup</span>
            </button>
            {showBackupMenu && (
              <div className="absolute right-0 mt-1.5 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                <button
                  onClick={() => {
                    setShowBackupMenu(false);
                    onExportBackup();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Save JSON Backup
                </button>
                <button
                  onClick={() => {
                    setShowBackupMenu(false);
                    backupInputRef.current?.click();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Load JSON Backup
                </button>
              </div>
            )}
          </div>

          <button
            onClick={onToggleTheme}
            className="glass-pill-btn rounded-lg border border-slate-200/80 bg-white/70 p-1.5 text-slate-600 backdrop-blur-md hover:bg-white/95 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:bg-slate-800"
            title="Toggle light/dark theme"
            aria-label="Toggle theme"
          >
            {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Horizontally Scrollable Domain & Status Strip (< lg) */}
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto whitespace-nowrap border-t border-slate-200/60 px-3 py-1.5 lg:hidden dark:border-slate-800/60">
        {renderIndustryPills(true)}
        <button
          onClick={onOpenWatermark}
          className="glass-pill-btn inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-200/80 bg-white/70 px-2.5 py-1 text-xs font-medium text-slate-700 backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-200"
          title="Configure sender, client, proposal ref & watermark"
        >
          <ShieldCheck className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
          <span className="max-w-[120px] truncate">{identity.client_name || identity.sender_company}</span>
          <span className="rounded bg-slate-100/90 px-1.5 py-0.5 text-[10px] text-slate-500 dark:bg-slate-700/90 dark:text-slate-300">
            {identity.proposal_ref}
          </span>
        </button>
      </div>

      {/* Shared Hidden Backup File Input */}
      <input
        ref={backupInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportBackup(f);
          e.target.value = "";
        }}
      />

      {/* Custom Industry Modal */}
      {showCustomModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-xs sm:p-4">
          <div className="max-h-[90dvh] w-[95vw] max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:w-full dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Configure Custom Industry Pack
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Enter any domain (e.g., Aerospace Machining, Battery Gigafactory, Pharma Cleanroom, Enterprise IT/AI). QuoteLine AI will synthesize standards & KPIs via Google Search.
            </p>
            <input
              type="text"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="e.g., EV Battery Pack Assembly"
              className="mt-3 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base outline-none focus:border-blue-500 sm:py-2 sm:text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                onClick={() => setShowCustomModal(false)}
                className="min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  const trimmed = customInput.trim();
                  if (trimmed) {
                    onSelectIndustry("custom", trimmed);
                    setShowCustomModal(false);
                  }
                }}
                className="min-h-[40px] rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Activate Industry Pack
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
