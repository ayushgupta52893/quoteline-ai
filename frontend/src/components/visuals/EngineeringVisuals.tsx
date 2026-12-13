"use client";

import React from "react";
import { ProposalData } from "@/types/proposal";

function detectMatch(corpus: string, patterns: Array<[string, string]>, fallback: string): string {
  const low = corpus.toLowerCase();
  for (const [needle, label] of patterns) {
    if (low.includes(needle)) return label;
  }
  return fallback;
}

export function extractArchitectureNodes(proposal: ProposalData) {
  const corpus = [
    proposal.title,
    proposal.executive_summary,
    ...proposal.word_sections.map((s) => `${s.title} ${s.content}`),
    ...proposal.bom_items.map((b) => `${b.item} ${b.specification}`),
    ...proposal.compliance_matrix.map((c) => `${c.requirement} ${c.remarks}`),
  ].join(" ");

  const robotOem = detectMatch(
    corpus,
    [
      ["fanuc", "FANUC Robot Cell (R-2000iC / Spot)"],
      ["kuka", "KUKA KR QUANTEC Robot Cell"],
      ["abb", "ABB IRB Industrial Robot"],
      ["yaskawa", "Yaskawa Motoman Robot"],
      ["kawasaki", "Kawasaki Robotics Cell"],
      ["checking", "CMM & Checking Fixture Station"],
      ["geo-fixture", "BIW Geo-Fixture Datum Station"],
    ],
    proposal.industry_mode !== "tool_design" ? "Tooling / Robotic Workcell" : "Precision Fixture Station"
  );

  const toolingEoat = detectMatch(
    corpus,
    [
      ["servo spot", "Servo Spot Weld Gun & Dress Pack"],
      ["spot weld", "Spot Weld Gun & Tip Dresser"],
      ["vacuum", "Carbon-Fiber Vacuum EOAT"],
      ["eoat", "Custom Multi-Zone EOAT Gripper"],
      ["tünkers", "Tünkers Power Clamps & NAAMS"],
      ["destaco", "Destaco Clamps & NAAMS Pins"],
      ["naams", "NAAMS Locators, NC Blocks & Clamps"],
      ["gripper", "Pneumatic / Servo Gripper EOAT"],
    ],
    proposal.industry_mode === "tool_design" ? "NAAMS Tooling & Clamp Package" : "EOAT & Process End-Effector"
  );

  const plcSafety = detectMatch(
    corpus,
    [
      ["s7-1500", "Siemens S7-1500F (PROFINET/PROFIsafe)"],
      ["tia portal", "Siemens TIA Portal Safety PLC"],
      ["guardlogix", "Rockwell GuardLogix (EtherNet/IP CIP)"],
      ["compactlogix", "Rockwell CompactLogix Safety PLC"],
      ["mitsubishi", "Mitsubishi MELSEC (CC-Link IE)"],
      ["iso 13849", "Safety PLC (ISO 13849-1 PL d/e)"],
    ],
    proposal.industry_mode !== "tool_design" ? "Safety PLC & HMI (ISO 10218-2 / PL e)" : "Pneumatic Valve Manifold & 24V I/O"
  );

  const visionSensors = detectMatch(
    corpus,
    [
      ["3d vision", "3D Structured-Light Vision + Scanners"],
      ["vision", "Machine Vision + Safety Light Curtains"],
      ["poka-yoke", "Inductive Poka-Yoke & Proximity Sensors"],
      ["cmm", "CMM Probe & Gage R&R <= 10%"],
      ["light curtain", "Light Curtains & Area Laser Scanners"],
    ],
    "Poka-Yoke Sensors & Safety Perimeter"
  );

  const low = corpus.toLowerCase();
  let materialIn = "Incoming Stamped / Sub-Assembly Parts";
  if (low.includes("carton") || low.includes("pallet")) materialIn = "Infeed Conveyor & Mixed Cartons";
  else if (low.includes("door")) materialIn = "Stamped Aluminum Door Panels (RPS)";

  let materialOut = "Certified Assembly / MES Traceability";
  if (low.includes("pallet")) materialOut = "Palletized Load & Outfeed AGV/Conveyor";
  else if (proposal.industry_mode === "tool_design") materialOut = "CMM Certified Part / Buy-Off Complete";

  return { materialIn, robotOem, toolingEoat, plcSafety, visionSensors, materialOut };
}

export function ArchitectureDiagramSvg({ proposal }: { proposal: ProposalData }) {
  const n = extractArchitectureNodes(proposal);

  const Box = ({
    x,
    y,
    w,
    h,
    title,
    sub,
    fill,
    stroke,
    titleColor,
  }: {
    x: number;
    y: number;
    w: number;
    h: number;
    title: string;
    sub: string;
    fill: string;
    stroke: string;
    titleColor: string;
  }) => (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={10} fill={fill} stroke={stroke} strokeWidth={1.6} />
      <text x={x + w / 2} y={y + 26} textAnchor="middle" fontSize={10} fontWeight={700} fill={titleColor}>
        {title}
      </text>
      <text x={x + w / 2} y={y + 48} textAnchor="middle" fontSize={9.5} fill="#334155">
        {sub.length > 36 ? `${sub.slice(0, 34)}…` : sub}
      </text>
    </g>
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-slate-900">
          System & Cell Architecture Diagram
        </span>
        <span className="text-[10px] text-slate-500">
          Blue: Material Flow • Dashed Green: Safety PLC & Sensor I/O
        </span>
      </div>
      <svg viewBox="0 0 840 250" className="h-auto w-full" role="img" aria-label="System and Cell Architecture Diagram">
        <defs>
          <marker id="arrowBlue" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
            <path d="M0,0 L0,6 L7,3 z" fill="#1D4ED8" />
          </marker>
          <marker id="arrowGreen" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
            <path d="M0,0 L0,6 L7,3 z" fill="#059669" />
          </marker>
        </defs>

        {/* Row 1 */}
        <Box x={16} y={20} w={225} h={72} title="1. MATERIAL INFEED" sub={n.materialIn} fill="#F8FAFC" stroke="#64748B" titleColor="#0F172A" />
        <Box x={306} y={20} w={228} h={72} title="2. PRIMARY ROBOT / TOOLING" sub={n.robotOem} fill="#EFF6FF" stroke="#1D4ED8" titleColor="#1E3A8A" />
        <Box x={598} y={20} w={225} h={72} title="3. CERTIFIED OUTPUT" sub={n.materialOut} fill="#ECFDF5" stroke="#059669" titleColor="#065F46" />

        {/* Row 2 */}
        <Box x={16} y={150} w={225} h={72} title="4. VISION & POKA-YOKE" sub={n.visionSensors} fill="#FFFBEB" stroke="#D97706" titleColor="#92400E" />
        <Box x={306} y={150} w={228} h={72} title="5. TOOLING / EOAT KIT" sub={n.toolingEoat} fill="#F5F3FF" stroke="#7C3AED" titleColor="#5B21B6" />
        <Box x={598} y={150} w={225} h={72} title="6. PLC & SAFETY CONTROL" sub={n.plcSafety} fill="#F1F5F9" stroke="#0F172A" titleColor="#0F172A" />

        {/* Material Flow Arrows */}
        <line x1={241} y1={56} x2={298} y2={56} stroke="#1D4ED8" strokeWidth={2.2} markerEnd="url(#arrowBlue)" />
        <line x1={534} y1={56} x2={590} y2={56} stroke="#1D4ED8" strokeWidth={2.2} markerEnd="url(#arrowBlue)" />

        {/* Control & Sensor Dashed Arrows */}
        <line x1={420} y1={150} x2={420} y2={98} stroke="#059669" strokeWidth={1.6} strokeDasharray="5 4" markerEnd="url(#arrowGreen)" />
        <line x1={241} y1={186} x2={298} y2={186} stroke="#059669" strokeWidth={1.6} strokeDasharray="5 4" markerEnd="url(#arrowGreen)" />
        <line x1={598} y1={186} x2={542} y2={186} stroke="#059669" strokeWidth={1.6} strokeDasharray="5 4" markerEnd="url(#arrowGreen)" />
        <line x1={710} y1={150} x2={710} y2={98} stroke="#059669" strokeWidth={1.6} strokeDasharray="5 4" markerEnd="url(#arrowGreen)" />
      </svg>
    </div>
  );
}

export function BomCostChartSvg({ proposal }: { proposal: ProposalData }) {
  const items = proposal.bom_items || [];
  const currency = proposal.identity.currency || "USD";
  const subtotal = items.reduce((acc, it) => acc + Number(it.qty || 0) * Number(it.unit_cost || 0), 0);
  const cont = subtotal * (Number(proposal.contingency_percent || 0) / 100);
  const tax = (subtotal + cont) * (Number(proposal.tax_rate_percent || 0) / 100);
  const grandTotal = subtotal + cont + tax;

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
        Commercial BOM Cost Breakdown Chart will render automatically once BOM items are populated.
      </div>
    );
  }

  const sorted = [...items]
    .map((it) => ({
      label: it.item,
      value: Number(it.qty || 0) * Number(it.unit_cost || 0),
    }))
    .sort((a, b) => b.value - a.value);

  const top = sorted.slice(0, 6);
  if (sorted.length > 6) {
    top.push({
      label: "Other Scope Items",
      value: sorted.slice(6).reduce((s, r) => s + r.value, 0),
    });
  }
  const maxVal = Math.max(...top.map((t) => t.value), 1);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-slate-900">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-slate-900">
          Commercial BOM Cost Breakdown ({currency})
        </span>
        <span className="text-[11px] font-semibold text-blue-700">
          Subtotal: {currency} {subtotal.toLocaleString(undefined, { maximumFractionDigits: 0 })} • Grand Total:{" "}
          {currency} {grandTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })}
        </span>
      </div>

      <div className="space-y-2">
        {top.map((row, idx) => {
          const pct = subtotal > 0 ? (row.value / subtotal) * 100 : 0;
          const barW = Math.max(4, (row.value / maxVal) * 100);
          return (
            <div key={idx} className="grid grid-cols-12 items-center gap-2 text-[11px]">
              <div className="col-span-4 truncate font-medium text-slate-700" title={row.label}>
                {row.label}
              </div>
              <div className="col-span-5 h-4 overflow-hidden rounded bg-slate-100">
                <div
                  className={`h-full rounded ${idx === 0 ? "bg-blue-700" : "bg-blue-500"}`}
                  style={{ width: `${barW}%` }}
                />
              </div>
              <div className="col-span-3 text-right font-mono text-[10.5px] font-semibold text-slate-800">
                {row.value.toLocaleString(undefined, { maximumFractionDigits: 0 })} ({pct.toFixed(1)}%)
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function GanttTimelineSvg({ proposal }: { proposal: ProposalData }) {
  const rows = proposal.milestones;
  const parsed = (() => {
    if (!rows.length) {
      return [
        { phase: "Concept & 3D Design", start: 0, dur: 3, owner: "Vendor" },
        { phase: "Procurement & Mfg", start: 2, dur: 5, owner: "Vendor" },
        { phase: "Assembly & OLP Sim", start: 6, dur: 4, owner: "Vendor" },
        { phase: "FAT Run-Off", start: 9, dur: 2, owner: "Joint" },
        { phase: "SAT & SOP Handover", start: 11, dur: 3, owner: "Joint" },
      ];
    }
    let cursor = 0;
    return rows.slice(0, 8).map((ms, idx) => {
      const m = (ms.duration || "").match(/(\d+(?:\.\d+)?)/);
      let dur = m ? parseFloat(m[1]) : 2;
      if ((ms.duration || "").toLowerCase().includes("day")) dur = Math.max(0.5, Math.round((dur / 5) * 10) / 10);
      else if ((ms.duration || "").toLowerCase().includes("month")) dur = dur * 4;
      dur = Math.max(1, Math.min(16, dur));

      let start = cursor;
      if (ms.target_week) {
        const wm = ms.target_week.match(/(\d+)/);
        if (wm) start = Math.max(0, parseInt(wm[1], 10) - 1);
      } else if (idx > 0 && dur >= 2) {
        start = Math.max(0, cursor - 0.5);
      }
      cursor = start + dur;
      return { phase: ms.phase, start, dur, owner: ms.owner };
    });
  })();

  const maxWeek = Math.max(...parsed.map((b) => b.start + b.dur), 12);
  const palette = ["#0F172A", "#1D4ED8", "#2563EB", "#0284C7", "#059669", "#7C3AED", "#D97706", "#334155"];

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-slate-900">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[11px] font-bold text-slate-900">
          Project Execution Gantt & Milestone Timeline
        </span>
        <span className="text-[10px] text-slate-500">Total Horizon: {Math.ceil(maxWeek)} Weeks</span>
      </div>

      <div className="space-y-1.5">
        {parsed.map((b, idx) => {
          const leftPct = (b.start / maxWeek) * 100;
          const widthPct = Math.max(5, (b.dur / maxWeek) * 100);
          return (
            <div key={idx} className="grid grid-cols-12 items-center gap-2 text-[11px]">
              <div className="col-span-4 truncate font-medium text-slate-800" title={b.phase}>
                {b.phase}
              </div>
              <div className="relative col-span-6 h-4 rounded bg-slate-100">
                <div
                  className="absolute top-0.5 bottom-0.5 rounded"
                  style={{
                    left: `${leftPct}%`,
                    width: `${widthPct}%`,
                    backgroundColor: palette[idx % palette.length],
                  }}
                />
              </div>
              <div className="col-span-2 text-right text-[10px] text-slate-600">
                W{Math.floor(b.start) + 1}–W{Math.ceil(b.start + b.dur)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
