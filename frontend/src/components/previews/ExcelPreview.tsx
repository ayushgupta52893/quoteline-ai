"use client";

import React, { useRef, useState } from "react";
import { Brain, Loader2, Plus, Trash2 } from "lucide-react";
import { BomCostChartSvg, GanttTimelineSvg } from "@/components/visuals/EngineeringVisuals";
import {
  BomItem,
  ComplianceRow,
  ComplianceStatus,
  MilestoneRow,
  ProposalData,
  RiskLevel,
} from "@/types/proposal";

interface ExcelPreviewProps {
  proposal: ProposalData;
  onChange: (updated: ProposalData) => void;
  onSaveAndTeach?: (sectionName: string, originalText: string, editedText: string) => Promise<void>;
  recentlyUpdated?: boolean;
}

export default function ExcelPreview({
  proposal,
  onChange,
  onSaveAndTeach,
  recentlyUpdated = false,
}: ExcelPreviewProps) {
  const [sheet, setSheet] = useState<"bom" | "oee" | "milestones" | "compliance">("bom");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [teaching, setTeaching] = useState(false);
  const origSheetSnapshotRef = useRef<Record<string, string>>({});

  const statusBadgeClass = (status: ComplianceStatus) => {
    switch (status) {
      case "Compliant":
        return "bg-emerald-100 text-emerald-800 border-emerald-200";
      case "Partial":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "Deviation":
        return "bg-rose-100 text-rose-800 border-rose-200";
      default:
        return "bg-orange-100 text-orange-800 border-orange-200";
    }
  };

  // BOM live calculations
  const subtotal = proposal.bom_items.reduce((acc, it) => acc + Number(it.qty || 0) * Number(it.unit_cost || 0), 0);
  const contAmt = subtotal * (Number(proposal.contingency_percent || 0) / 100);
  const taxAmt = (subtotal + contAmt) * (Number(proposal.tax_rate_percent || 0) / 100);
  const grandTotal = subtotal + contAmt + taxAmt;

  const filteredCompliance =
    statusFilter === "All"
      ? proposal.compliance_matrix
      : proposal.compliance_matrix.filter((r) => r.status === statusFilter);

  const updateCompliance = (id: string, patch: Partial<ComplianceRow>) => {
    onChange({
      ...proposal,
      compliance_matrix: proposal.compliance_matrix.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  };

  const addComplianceRow = () => {
    const nextNum = proposal.compliance_matrix.length + 1;
    const row: ComplianceRow = {
      id: `cl-${Date.now()}`,
      clause_id: `CL-${String(nextNum).padStart(2, "0")}`,
      category: "Technical",
      requirement: "New specification clause",
      status: "Clarification Required",
      remarks: "",
      risk_level: "Medium",
    };
    onChange({ ...proposal, compliance_matrix: [...proposal.compliance_matrix, row] });
  };

  const updateBom = (id: string, patch: Partial<BomItem>) => {
    onChange({
      ...proposal,
      bom_items: proposal.bom_items.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    });
  };

  const addBomRow = () => {
    const nextNum = proposal.bom_items.length + 1;
    const row: BomItem = {
      id: `bom-${Date.now()}`,
      item_no: String(nextNum).padStart(2, "0"),
      item: "New Engineering Line Item",
      specification: "TBD",
      qty: 1,
      unit: "Lot",
      unit_cost: 0,
      category: "Hardware",
    };
    onChange({ ...proposal, bom_items: [...proposal.bom_items, row] });
  };

  const updateMilestone = (id: string, patch: Partial<MilestoneRow>) => {
    onChange({
      ...proposal,
      milestones: proposal.milestones.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    });
  };

  const addMilestoneRow = () => {
    const row: MilestoneRow = {
      id: `ms-${Date.now()}`,
      phase: "New Phase",
      duration: "2 Weeks",
      deliverable: "Milestone deliverable",
      owner: "Vendor",
      target_week: "W+",
    };
    onChange({ ...proposal, milestones: [...proposal.milestones, row] });
  };

  const oeeRows = [
    ["Industry Domain", proposal.custom_industry_name || proposal.industry_mode.replace("_", " ").toUpperCase(), "Active Rulebook", "Design Freeze"],
    ["Overall Equipment Effectiveness (OEE)", ">= 85%", "Automotive BIW / Cell Benchmark", "8-Hour Production Run-Off"],
    ["Functional Safety Compliance", "ISO 10218-2 / ISO 13849-1 PL d-e", "Mandatory Safety Envelope", "SISTEMA + Safety Sign-Off"],
    ["Repeatability / MSA Gage R&R", "<= 10% (or +/- 0.05 mm)", "AIAG MSA / ASME Y14.5", "CMM & 30-Part Trial"],
    ["Total Commercial Value", `${proposal.identity.currency} ${grandTotal.toLocaleString(undefined, { maximumFractionDigits: 2 })}`, `${proposal.bom_items.length} BOM Line Items`, "Commercial Audit"],
  ];

  return (
    <div className={`flex h-full flex-col bg-white dark:bg-slate-950 ${recentlyUpdated ? "ring-2 ring-inset ring-emerald-400/60" : ""}`}>
      {/* Sheet Tabs Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 sm:px-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto whitespace-nowrap">
          {(
            [
              ["bom", `BOM & Costing (${proposal.bom_items.length})`],
              ["oee", "Process & OEE"],
              ["milestones", `Project Schedule (${proposal.milestones.length})`],
              ["compliance", `Compliance Matrix (${proposal.compliance_matrix.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setSheet(id)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                sheet === id
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sheet === "compliance" && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-base outline-none sm:text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="All">All Statuses</option>
              <option value="Compliant">Compliant</option>
              <option value="Partial">Partial</option>
              <option value="Deviation">Deviation</option>
              <option value="Clarification Required">Clarification Required</option>
            </select>
          )}
          {sheet !== "oee" && (
            <button
              onClick={() => {
                if (sheet === "compliance") addComplianceRow();
                else if (sheet === "bom") addBomRow();
                else addMilestoneRow();
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Row
            </button>
          )}
          {onSaveAndTeach && (
            <button
              disabled={teaching}
              onClick={async () => {
                const payloadObj =
                  sheet === "bom"
                    ? { bom: proposal.bom_items, contingency: proposal.contingency_percent, tax: proposal.tax_rate_percent }
                    : sheet === "compliance"
                    ? proposal.compliance_matrix
                    : proposal.milestones;
                const serialized = JSON.stringify(payloadObj);
                const orig = origSheetSnapshotRef.current[sheet] ?? serialized;
                setTeaching(true);
                try {
                  await onSaveAndTeach(`Excel ${sheet.toUpperCase()}`, orig, serialized);
                  origSheetSnapshotRef.current[sheet] = serialized;
                } finally {
                  setTeaching(false);
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-700 hover:bg-purple-100 disabled:opacity-50 dark:border-purple-800 dark:bg-purple-950/60 dark:text-purple-300"
            >
              {teaching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Brain className="h-3.5 w-3.5" />}
              Save &amp; Teach AI
            </button>
          )}
        </div>
      </div>

      {/* Spreadsheet Grid */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-4">
        {sheet === "bom" && (
          <div className="space-y-4">
            <div className="w-full overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 text-left text-[11px] font-semibold text-white">
                  <th className="border border-slate-700 px-2.5 py-2">#</th>
                  <th className="border border-slate-700 px-2.5 py-2">Item</th>
                  <th className="border border-slate-700 px-2.5 py-2">Specification</th>
                  <th className="border border-slate-700 px-2.5 py-2 text-right">Qty</th>
                  <th className="border border-slate-700 px-2.5 py-2">Unit</th>
                  <th className="border border-slate-700 px-2.5 py-2 text-right">Unit Cost ({proposal.identity.currency})</th>
                  <th className="border border-slate-700 px-2.5 py-2 text-right">Extended ({proposal.identity.currency})</th>
                  <th className="border border-slate-700 px-2 py-2" />
                </tr>
              </thead>
              <tbody>
                {proposal.bom_items.map((item) => {
                  const ext = Number(item.qty || 0) * Number(item.unit_cost || 0);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/60">
                      <td className="border border-slate-200 p-1.5 dark:border-slate-800">
                        <input
                          value={item.item_no}
                          onChange={(e) => updateBom(item.id, { item_no: e.target.value })}
                          className="w-10 bg-transparent font-mono outline-none"
                        />
                      </td>
                      <td className="border border-slate-200 p-1.5 dark:border-slate-800">
                        <input
                          value={item.item}
                          onChange={(e) => updateBom(item.id, { item: e.target.value })}
                          className="w-full min-w-[160px] bg-transparent font-medium outline-none"
                        />
                      </td>
                      <td className="border border-slate-200 p-1.5 dark:border-slate-800">
                        <input
                          value={item.specification}
                          onChange={(e) => updateBom(item.id, { specification: e.target.value })}
                          className="w-full min-w-[180px] bg-transparent outline-none"
                        />
                      </td>
                      <td className="border border-slate-200 p-1.5 dark:border-slate-800">
                        <input
                          type="number"
                          min={0}
                          value={item.qty}
                          onChange={(e) => updateBom(item.id, { qty: parseFloat(e.target.value) || 0 })}
                          className="w-16 bg-transparent text-right font-mono outline-none"
                        />
                      </td>
                      <td className="border border-slate-200 p-1.5 dark:border-slate-800">
                        <input
                          value={item.unit}
                          onChange={(e) => updateBom(item.id, { unit: e.target.value })}
                          className="w-14 bg-transparent outline-none"
                        />
                      </td>
                      <td className="border border-slate-200 p-1.5 dark:border-slate-800">
                        <input
                          type="number"
                          min={0}
                          value={item.unit_cost}
                          onChange={(e) => updateBom(item.id, { unit_cost: parseFloat(e.target.value) || 0 })}
                          className="w-24 bg-transparent text-right font-mono outline-none"
                        />
                      </td>
                      <td className="border border-slate-200 bg-slate-50/70 p-1.5 text-right font-mono font-semibold dark:border-slate-800 dark:bg-slate-900">
                        {ext.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="border border-slate-200 p-1 text-center dark:border-slate-800">
                        <button
                          onClick={() =>
                            onChange({
                              ...proposal,
                              bom_items: proposal.bom_items.filter((b) => b.id !== item.id),
                            })
                          }
                          className="rounded p-1 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                </tbody>
              </table>
            </div>

            {/* Totals & Embedded Cost Breakdown Chart */}
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
              <div className="xl:col-span-7">
                <BomCostChartSvg proposal={proposal} />
              </div>
              <div className="xl:col-span-5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="flex justify-between py-1">
                  <span className="text-slate-600 dark:text-slate-400">Subtotal (Base Scope)</span>
                  <span className="font-mono font-semibold">
                    {proposal.identity.currency} {subtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                    Contingency (%)
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={proposal.contingency_percent}
                      onChange={(e) => onChange({ ...proposal, contingency_percent: parseFloat(e.target.value) || 0 })}
                      className="w-12 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right text-[11px] dark:border-slate-700 dark:bg-slate-950"
                    />
                  </span>
                  <span className="font-mono">
                    {proposal.identity.currency} {contAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                    Tax / Duties (%)
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={proposal.tax_rate_percent}
                      onChange={(e) => onChange({ ...proposal, tax_rate_percent: parseFloat(e.target.value) || 0 })}
                      className="w-12 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right text-[11px] dark:border-slate-700 dark:bg-slate-950"
                    />
                  </span>
                  <span className="font-mono">
                    {proposal.identity.currency} {taxAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="mt-2 flex justify-between border-t border-slate-300 pt-2 text-sm font-bold text-slate-900 dark:border-slate-700 dark:text-white">
                  <span>Grand Total</span>
                  <span className="font-mono text-blue-700 dark:text-blue-400">
                    {proposal.identity.currency} {grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {sheet === "oee" && (
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 text-left text-[11px] font-semibold text-white">
                  <th className="border border-slate-700 px-3 py-2">Parameter</th>
                  <th className="border border-slate-700 px-3 py-2">Target Value</th>
                  <th className="border border-slate-700 px-3 py-2">Basis / Standard</th>
                  <th className="border border-slate-700 px-3 py-2">Verification Method</th>
                </tr>
              </thead>
              <tbody>
                {oeeRows.map(([param, val, basis, method], i) => (
                  <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-900/60">
                    <td className="border border-slate-200 px-3 py-2 font-semibold dark:border-slate-800">{param}</td>
                    <td className="border border-slate-200 px-3 py-2 font-medium text-blue-700 dark:border-slate-800 dark:text-blue-400">{val}</td>
                    <td className="border border-slate-200 px-3 py-2 dark:border-slate-800">{basis}</td>
                    <td className="border border-slate-200 px-3 py-2 dark:border-slate-800">{method}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {sheet === "milestones" && (
          <div className="space-y-4">
            <div className="w-full overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 text-left text-[11px] font-semibold text-white">
                  <th className="border border-slate-700 px-2.5 py-2">Phase</th>
                  <th className="border border-slate-700 px-2.5 py-2">Duration</th>
                  <th className="border border-slate-700 px-2.5 py-2">Key Deliverable</th>
                  <th className="border border-slate-700 px-2.5 py-2">Owner</th>
                  <th className="border border-slate-700 px-2.5 py-2" />
                </tr>
              </thead>
              <tbody>
                {proposal.milestones.map((ms) => (
                  <tr key={ms.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/60">
                    <td className="border border-slate-200 p-1.5 dark:border-slate-800">
                      <input
                        value={ms.phase}
                        onChange={(e) => updateMilestone(ms.id, { phase: e.target.value })}
                        className="w-full bg-transparent font-medium outline-none"
                      />
                    </td>
                    <td className="border border-slate-200 p-1.5 dark:border-slate-800">
                      <input
                        value={ms.duration}
                        onChange={(e) => updateMilestone(ms.id, { duration: e.target.value })}
                        className="w-24 bg-transparent outline-none"
                      />
                    </td>
                    <td className="border border-slate-200 p-1.5 dark:border-slate-800">
                      <input
                        value={ms.deliverable}
                        onChange={(e) => updateMilestone(ms.id, { deliverable: e.target.value })}
                        className="w-full min-w-[220px] bg-transparent outline-none"
                      />
                    </td>
                    <td className="border border-slate-200 p-1.5 dark:border-slate-800">
                      <input
                        value={ms.owner}
                        onChange={(e) => updateMilestone(ms.id, { owner: e.target.value })}
                        className="w-32 bg-transparent outline-none"
                      />
                    </td>
                    <td className="border border-slate-200 p-1 text-center dark:border-slate-800">
                      <button
                        onClick={() =>
                          onChange({
                            ...proposal,
                            milestones: proposal.milestones.filter((m) => m.id !== ms.id),
                          })
                        }
                        className="rounded p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                </tbody>
              </table>
            </div>
            <GanttTimelineSvg proposal={proposal} />
          </div>
        )}

        {sheet === "compliance" && (
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-xs">
            <thead>
              <tr className="bg-slate-900 text-left text-[11px] font-semibold text-white">
                <th className="border border-slate-700 px-2.5 py-2">Clause</th>
                <th className="border border-slate-700 px-2.5 py-2">Category</th>
                <th className="border border-slate-700 px-2.5 py-2">Requirement</th>
                <th className="border border-slate-700 px-2.5 py-2">Status</th>
                <th className="border border-slate-700 px-2.5 py-2">Technical Remarks</th>
                <th className="border border-slate-700 px-2.5 py-2">Risk</th>
                <th className="border border-slate-700 px-2 py-2" />
              </tr>
            </thead>
            <tbody>
              {filteredCompliance.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/60">
                  <td className="border border-slate-200 p-1.5 dark:border-slate-800">
                    <input
                      value={row.clause_id}
                      onChange={(e) => updateCompliance(row.id, { clause_id: e.target.value })}
                      className="w-16 bg-transparent font-mono outline-none"
                    />
                  </td>
                  <td className="border border-slate-200 p-1.5 dark:border-slate-800">
                    <input
                      value={row.category}
                      onChange={(e) => updateCompliance(row.id, { category: e.target.value })}
                      className="w-24 bg-transparent outline-none"
                    />
                  </td>
                  <td className="border border-slate-200 p-1.5 dark:border-slate-800">
                    <input
                      value={row.requirement}
                      onChange={(e) => updateCompliance(row.id, { requirement: e.target.value })}
                      className="w-full min-w-[200px] bg-transparent outline-none"
                    />
                  </td>
                  <td className="border border-slate-200 p-1.5 dark:border-slate-800">
                    <select
                      value={row.status}
                      onChange={(e) => updateCompliance(row.id, { status: e.target.value as ComplianceStatus })}
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold outline-none ${statusBadgeClass(row.status)}`}
                    >
                      <option value="Compliant">Compliant</option>
                      <option value="Partial">Partial</option>
                      <option value="Deviation">Deviation</option>
                      <option value="Clarification Required">Clarification Required</option>
                    </select>
                  </td>
                  <td className="border border-slate-200 p-1.5 dark:border-slate-800">
                    <input
                      value={row.remarks}
                      onChange={(e) => updateCompliance(row.id, { remarks: e.target.value })}
                      className="w-full min-w-[160px] bg-transparent outline-none"
                    />
                  </td>
                  <td className="border border-slate-200 p-1.5 dark:border-slate-800">
                    <select
                      value={row.risk_level}
                      onChange={(e) => updateCompliance(row.id, { risk_level: e.target.value as RiskLevel })}
                      className="bg-transparent outline-none"
                    >
                      <option value="Low">Low</option>
                      <option value="Medium">Medium</option>
                      <option value="High">High</option>
                    </select>
                  </td>
                  <td className="border border-slate-200 p-1 text-center dark:border-slate-800">
                    <button
                      onClick={() =>
                        onChange({
                          ...proposal,
                          compliance_matrix: proposal.compliance_matrix.filter((r) => r.id !== row.id),
                        })
                      }
                      className="rounded p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
