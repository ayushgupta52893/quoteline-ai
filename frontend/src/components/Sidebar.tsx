"use client";

import React, { useEffect, useState } from "react";
import {
  Brain,
  Check,
  Edit3,
  MessageSquarePlus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { ThreadSummary } from "@/types/proposal";

interface SidebarProps {
  open: boolean;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  threads: ThreadSummary[];
  activeThreadId: string | null;
  onNewChat: () => void;
  onSelectThread: (id: string) => void;
  onRenameThread: (id: string, title: string) => void;
  onDeleteThread: (id: string) => void;
  onOpenMemoryDrawer: () => void;
  memoryCount: number;
}

export default function Sidebar({
  open,
  mobileOpen = false,
  onCloseMobile,
  threads,
  activeThreadId,
  onNewChat,
  onSelectThread,
  onRenameThread,
  onDeleteThread,
  onOpenMemoryDrawer,
  memoryCount,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseMobile?.();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const filtered = threads.filter((t) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      t.title.toLowerCase().includes(q) ||
      (t.client_name || "").toLowerCase().includes(q)
    );
  });

  const renderContent = (isDrawer: boolean) => (
    <>
      {isDrawer && (
        <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2.5 dark:border-slate-800">
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            Saved Bid Threads
          </span>
          <button
            onClick={() => onCloseMobile?.()}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
            aria-label="Close sidebar drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="p-3">
        <button
          onClick={onNewChat}
          className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
        >
          <MessageSquarePlus className="h-4 w-4" />
          New Proposal Chat
        </button>

        <div className="relative mt-2.5">
          <Search className="pointer-events-none absolute left-2.5 top-3 h-3.5 w-3.5 text-slate-400 sm:top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search saved bids..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-2.5 text-base outline-none focus:border-blue-500 sm:py-1.5 sm:text-xs dark:border-slate-700 dark:bg-slate-950"
          />
        </div>
      </div>

      <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        Saved Bid Threads ({filtered.length})
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto px-2 pb-3">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400 dark:border-slate-800">
            No saved proposal threads yet.
          </div>
        ) : (
          filtered.map((t) => {
            const isActive = t.id === activeThreadId;
            return (
              <div
                key={t.id}
                className={`group rounded-xl border px-2.5 py-2 transition ${
                  isActive
                    ? "border-blue-200 bg-white shadow-xs dark:border-blue-800 dark:bg-slate-800"
                    : "border-transparent hover:bg-white/70 dark:hover:bg-slate-800/50"
                }`}
              >
                {editingId === t.id ? (
                  <div className="flex items-center gap-1">
                    <input
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && editTitle.trim()) {
                          onRenameThread(t.id, editTitle.trim());
                          setEditingId(null);
                        }
                      }}
                      autoFocus
                      className="w-full rounded border border-blue-400 bg-white px-1.5 py-1 text-base outline-none sm:py-0.5 sm:text-xs dark:bg-slate-950"
                    />
                    <button
                      onClick={() => {
                        if (editTitle.trim()) onRenameThread(t.id, editTitle.trim());
                        setEditingId(null);
                      }}
                      className="rounded p-1.5 text-emerald-600 hover:bg-emerald-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-1">
                    <button
                      onClick={() => onSelectThread(t.id)}
                      className="min-w-0 flex-1 py-0.5 text-left"
                    >
                      <div className="truncate text-xs font-medium text-slate-800 dark:text-slate-100">
                        {t.title}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-400">
                        <span className="rounded bg-slate-100 px-1.5 py-0.2 text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                          {t.industry_mode.replace("_", " ")}
                        </span>
                        {t.client_name && <span className="truncate">{t.client_name}</span>}
                      </div>
                    </button>
                    <div className="flex shrink-0 items-center opacity-100 transition lg:opacity-0 lg:group-hover:opacity-100">
                      <button
                        onClick={() => {
                          setEditingId(t.id);
                          setEditTitle(t.title);
                        }}
                        className="rounded p-1.5 text-slate-400 hover:text-slate-700 lg:p-1 dark:hover:text-slate-200"
                        title="Rename"
                      >
                        <Edit3 className="h-3.5 w-3.5 lg:h-3 lg:w-3" />
                      </button>
                      <button
                        onClick={() => onDeleteThread(t.id)}
                        className="rounded p-1.5 text-slate-400 hover:text-red-600 lg:p-1"
                        title="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5 lg:h-3 lg:w-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Memory Drawer Trigger */}
      <div className="border-t border-slate-200 p-3 dark:border-slate-800">
        <button
          onClick={onOpenMemoryDrawer}
          className="flex min-h-[40px] w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 shadow-xs transition hover:border-blue-300 hover:bg-blue-50/40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <span className="flex items-center gap-2">
            <Brain className="h-4 w-4 text-purple-600 dark:text-purple-400" />
            Scoped Memory Rules
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-semibold text-purple-700 dark:bg-purple-950 dark:text-purple-300">
            <Sparkles className="h-2.5 w-2.5" />
            {memoryCount}
          </span>
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Desktop Inline Sidebar (lg+) */}
      {open && (
        <aside className="hidden h-full w-64 shrink-0 flex-col border-r border-slate-200 bg-slate-50/90 lg:flex dark:border-slate-800 dark:bg-slate-900/90">
          {renderContent(false)}
        </aside>
      )}

      {/* Mobile & Tablet Slide-Over Drawer (< lg) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs transition-opacity"
            onClick={() => onCloseMobile?.()}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 z-50 flex w-[85vw] max-w-72 flex-col border-r border-slate-200 bg-slate-50 pb-[env(safe-area-inset-bottom)] shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
