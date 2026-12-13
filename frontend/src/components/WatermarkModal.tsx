"use client";

import React, { useState } from "react";
import { ShieldCheck, X } from "lucide-react";
import { DocumentIdentity } from "@/types/proposal";

interface WatermarkModalProps {
  open: boolean;
  identity: DocumentIdentity;
  onSave: (updated: DocumentIdentity) => void;
  onClose: () => void;
}

export default function WatermarkModal({ open, identity, onSave, onClose }: WatermarkModalProps) {
  const [form, setForm] = useState<DocumentIdentity>(identity);

  React.useEffect(() => {
    setForm(identity);
  }, [identity, open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-xs sm:p-4">
      <div className="max-h-[90dvh] w-[95vw] max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl sm:w-full sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-blue-600" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Document Identity & Watermark Controls
            </h3>
          </div>
          <button
            onClick={onClose}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg p-1 text-slate-400 hover:bg-slate-100 sm:min-h-0 sm:min-w-0 dark:hover:bg-slate-800"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Sender Organization
            </label>
            <input
              value={form.sender_company}
              onChange={(e) => setForm({ ...form, sender_company: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base outline-none focus:border-blue-500 sm:text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Client Organization
            </label>
            <input
              value={form.client_name}
              onChange={(e) => setForm({ ...form, client_name: e.target.value })}
              placeholder="e.g., Tata Motors"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base outline-none focus:border-blue-500 sm:text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Proposal Reference #
            </label>
            <input
              value={form.proposal_ref}
              onChange={(e) => setForm({ ...form, proposal_ref: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base outline-none focus:border-blue-500 sm:text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Currency
            </label>
            <select
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base outline-none focus:border-blue-500 sm:text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="INR">INR (₹)</option>
              <option value="GBP">GBP (£)</option>
              <option value="JPY">JPY (¥)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Confidentiality / Watermark Stamp
            </label>
            <input
              value={form.watermark_text}
              onChange={(e) => setForm({ ...form, watermark_text: e.target.value })}
              placeholder="CONFIDENTIAL — DRAFT"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base outline-none focus:border-blue-500 sm:text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="sm:col-span-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Watermark Opacity
              </label>
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {Math.round(form.watermark_opacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.04}
              max={0.35}
              step={0.02}
              value={form.watermark_opacity}
              onChange={(e) => setForm({ ...form, watermark_opacity: parseFloat(e.target.value) })}
              className="mt-1 w-full accent-blue-600"
            />
          </div>
        </div>

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            onClick={onClose}
            className="min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              onSave(form);
              onClose();
            }}
            className="min-h-[40px] rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
          >
            Apply to All Previews & Exports
          </button>
        </div>
      </div>
    </div>
  );
}
