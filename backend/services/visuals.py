"""Data-driven engineering visuals & PNG diagram generator using Matplotlib."""

from __future__ import annotations

import matplotlib

matplotlib.use("Agg")

import io
import re
from typing import Any

import matplotlib.pyplot as plt
from matplotlib.backends.backend_agg import FigureCanvasAgg
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch

from schemas import ProposalData


def _detect_match(corpus: str, patterns: list[tuple[str, str]], default: str) -> str:
    low = corpus.lower()
    for needle, label in patterns:
        if needle in low:
            return label
    return default


def extract_architecture_nodes(proposal: ProposalData) -> dict[str, str]:
    """Extract System & Cell Architecture blocks from active ProposalData."""
    corpus_parts = [
        proposal.title,
        proposal.executive_summary,
        " ".join(f"{s.title} {s.content}" for s in proposal.word_sections),
        " ".join(f"{b.item} {b.specification}" for b in proposal.bom_items),
        " ".join(f"{c.requirement} {c.remarks}" for c in proposal.compliance_matrix),
    ]
    corpus = " ".join(corpus_parts)

    robot_oem = _detect_match(
        corpus,
        [
            ("fanuc", "FANUC Robot Cell (R-2000iC / Spot)"),
            ("kuka", "KUKA KR QUANTEC Robot Cell"),
            ("abb", "ABB IRB Industrial Robot"),
            ("yaskawa", "Yaskawa Motoman Robot"),
            ("kawasaki", "Kawasaki Robotics Cell"),
            ("checking", "CMM & Checking Fixture Station"),
            ("geo-fixture", "BIW Geo-Fixture Datum Station"),
        ],
        "Tooling / Robotic Workcell" if proposal.industry_mode != "tool_design" else "Precision Fixture Station",
    )

    tooling_eoat = _detect_match(
        corpus,
        [
            ("servo spot", "Servo Spot Weld Gun & Dress Pack"),
            ("spot weld", "Spot Weld Gun & Tip Dresser"),
            ("vacuum", "Carbon-Fiber Vacuum EOAT"),
            ("eoat", "Custom Multi-Zone EOAT Gripper"),
            ("tünkers", "Tünkers Power Clamps & NAAMS"),
            ("destaco", "Destaco Clamps & NAAMS Pins"),
            ("naams", "NAAMS Locators, NC Blocks & Clamps"),
            ("gripper", "Pneumatic / Servo Gripper EOAT"),
        ],
        "NAAMS Tooling & Clamp Package" if proposal.industry_mode == "tool_design" else "EOAT & Process End-Effector",
    )

    plc_safety = _detect_match(
        corpus,
        [
            ("s7-1500", "Siemens S7-1500F (PROFINET/PROFIsafe)"),
            ("tia portal", "Siemens TIA Portal Safety PLC"),
            ("guardlogix", "Rockwell GuardLogix (EtherNet/IP CIP)"),
            ("compactlogix", "Rockwell CompactLogix Safety PLC"),
            ("mitsubishi", "Mitsubishi MELSEC (CC-Link IE)"),
            ("iso 13849", "Safety PLC (ISO 13849-1 PL d/e)"),
        ],
        "Safety PLC & HMI (ISO 10218-2 / PL e)" if proposal.industry_mode != "tool_design" else "Pneumatic Valve Manifold & 24V I/O",
    )

    vision_sensors = _detect_match(
        corpus,
        [
            ("3d vision", "3D Structured-Light Vision + Scanners"),
            ("vision", "Machine Vision + Safety Light Curtains"),
            ("poka-yoke", "Inductive Poka-Yoke & Proximity Sensors"),
            ("cmm", "CMM Probe & Gage R&R <= 10%"),
            ("light curtain", "Light Curtains & Area Laser Scanners"),
        ],
        "Poka-Yoke Sensors & Safety Perimeter",
    )

    material_in = "Incoming Stamped / Sub-Assembly Parts"
    if "carton" in corpus.lower() or "pallet" in corpus.lower():
        material_in = "Infeed Conveyor & Mixed Cartons"
    elif "door" in corpus.lower():
        material_in = "Stamped Aluminum Door Panels (RPS)"

    material_out = "Certified Assembly / MES Traceability"
    if "pallet" in corpus.lower():
        material_out = "Palletized Load & Outfeed AGV/Conveyor"
    elif proposal.industry_mode == "tool_design":
        material_out = "CMM Certified Part / Buy-Off Complete"

    return {
        "material_in": material_in,
        "robot_oem": robot_oem,
        "tooling_eoat": tooling_eoat,
        "plc_safety": plc_safety,
        "vision_sensors": vision_sensors,
        "material_out": material_out,
    }


def _fig_to_png(fig) -> bytes:
    try:
        buf = io.BytesIO()
        canvas = FigureCanvasAgg(fig)
        canvas.print_png(buf)
        return buf.getvalue()
    finally:
        plt.close(fig)


def _draw_box(ax, x: float, y: float, w: float, h: float, title: str, subtitle: str, fc: str, ec: str, title_color: str = "#0F172A") -> None:
    box = FancyBboxPatch(
        (x, y),
        w,
        h,
        boxstyle="round,pad=0.02,rounding_size=0.03",
        facecolor=fc,
        edgecolor=ec,
        linewidth=1.5,
    )
    ax.add_patch(box)
    ax.text(x + w / 2, y + h * 0.65, title, ha="center", va="center", fontsize=8.5, fontweight="bold", color=title_color)
    ax.text(x + w / 2, y + h * 0.30, subtitle[:42], ha="center", va="center", fontsize=7.5, color="#334155")


def generate_architecture_diagram_png(proposal: ProposalData) -> bytes:
    """Render System & Cell Architecture Diagram PNG from ProposalData."""
    nodes = extract_architecture_nodes(proposal)
    fig = plt.figure(figsize=(10, 4.2), dpi=180, facecolor="#FFFFFF")
    ax = fig.add_subplot(111)
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")

    ax.text(
        0.02,
        0.93,
        f"System & Cell Architecture — {proposal.identity.client_name or proposal.title[:45]}",
        fontsize=11,
        fontweight="bold",
        color="#0F172A",
    )
    ax.text(
        0.02,
        0.86,
        "Solid Blue: Material & Part Flow   |   Dashed Emerald: Safety PLC, Fieldbus & Sensor I/O",
        fontsize=7.5,
        color="#64748B",
    )

    # Row 1: Material Flow (Infeed -> Primary Cell -> Outfeed)
    _draw_box(ax, 0.03, 0.48, 0.24, 0.26, "1. MATERIAL INFEED", nodes["material_in"], "#F8FAFC", "#64748B")
    _draw_box(ax, 0.37, 0.48, 0.26, 0.26, "2. PRIMARY ROBOT / TOOLING", nodes["robot_oem"], "#EFF6FF", "#1D4ED8", "#1E3A8A")
    _draw_box(ax, 0.73, 0.48, 0.24, 0.26, "3. CERTIFIED OUTPUT", nodes["material_out"], "#ECFDF5", "#059669", "#065F46")

    # Row 2: Tooling/EOAT, Sensors, PLC/Safety
    _draw_box(ax, 0.03, 0.10, 0.26, 0.24, "4. VISION & POKA-YOKE", nodes["vision_sensors"], "#FFFBEB", "#D97706", "#92400E")
    _draw_box(ax, 0.37, 0.10, 0.26, 0.24, "5. TOOLING / EOAT KIT", nodes["tooling_eoat"], "#F5F3FF", "#7C3AED", "#5B21B6")
    _draw_box(ax, 0.71, 0.10, 0.26, 0.24, "6. PLC & SAFETY CONTROL", nodes["plc_safety"], "#F1F5F9", "#0F172A", "#0F172A")

    # Material arrows
    for x1, x2 in [(0.275, 0.365), (0.635, 0.725)]:
        ax.add_patch(
            FancyArrowPatch((x1, 0.61), (x2, 0.61), arrowstyle="-|>", mutation_scale=13, linewidth=2.0, color="#1D4ED8")
        )

    # Vertical / Control arrows
    ax.add_patch(
        FancyArrowPatch((0.50, 0.35), (0.50, 0.47), arrowstyle="<->", mutation_scale=11, linewidth=1.4, linestyle="--", color="#059669")
    )
    ax.add_patch(
        FancyArrowPatch((0.295, 0.22), (0.365, 0.22), arrowstyle="-|>", mutation_scale=11, linewidth=1.4, linestyle="--", color="#059669")
    )
    ax.add_patch(
        FancyArrowPatch((0.705, 0.22), (0.635, 0.22), arrowstyle="<->", mutation_scale=11, linewidth=1.4, linestyle="--", color="#059669")
    )
    ax.add_patch(
        FancyArrowPatch((0.84, 0.35), (0.84, 0.47), arrowstyle="-|>", mutation_scale=11, linewidth=1.4, linestyle="--", color="#059669")
    )

    fig.tight_layout(pad=0.3)
    return _fig_to_png(fig)


def generate_cost_breakdown_png(proposal: ProposalData) -> bytes:
    """Render Commercial BOM Cost Breakdown horizontal bar chart PNG."""
    items = proposal.bom_items or []
    fig = plt.figure(figsize=(9.2, 4.2), dpi=180, facecolor="#FFFFFF")
    ax = fig.add_subplot(111)

    if not items:
        ax.axis("off")
        ax.text(0.5, 0.55, "Commercial BOM Cost Breakdown", ha="center", va="center", fontsize=12, fontweight="bold", color="#0F172A")
        ax.text(0.5, 0.42, "BOM line items will populate automatically once drafted.", ha="center", va="center", fontsize=9.5, color="#64748B")
        return _fig_to_png(fig)

    # Top 8 items (or aggregate tail)
    scored = sorted(
        [(it.item[:34], round(float(it.qty) * float(it.unit_cost), 2)) for it in items],
        key=lambda x: x[1],
        reverse=True,
    )
    if len(scored) > 7:
        head = scored[:7]
        tail_sum = sum(v for _, v in scored[7:])
        head.append(("Other Scope Items", tail_sum))
        scored = head

    labels = [x[0] for x in reversed(scored)]
    values = [x[1] for x in reversed(scored)]
    subtotal = sum(round(float(it.qty) * float(it.unit_cost), 2) for it in items)
    cont = subtotal * (float(proposal.contingency_percent or 0) / 100.0)
    tax = (subtotal + cont) * (float(proposal.tax_rate_percent or 0) / 100.0)
    grand = subtotal + cont + tax
    currency = proposal.identity.currency or "USD"

    palette = ["#1D4ED8" if i == len(values) - 1 else "#3B82F6" for i in range(len(values))]
    bars = ax.barh(labels, values, color=palette, height=0.58, edgecolor="none")
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.spines["left"].set_color("#CBD5E1")
    ax.spines["bottom"].set_color("#CBD5E1")
    ax.tick_params(axis="y", labelsize=8, colors="#1E293B")
    ax.tick_params(axis="x", labelsize=8, colors="#64748B")
    ax.grid(axis="x", linestyle="--", alpha=0.4, color="#CBD5E1")

    max_v = max(values) if values else 1.0
    ax.set_xlim(0, max_v * 1.28 if max_v > 0 else 100)
    for bar, val in zip(bars, values):
        pct = (val / subtotal * 100.0) if subtotal > 0 else 0.0
        ax.text(
            val + max_v * 0.015,
            bar.get_y() + bar.get_height() / 2,
            f"{currency} {val:,.0f} ({pct:.1f}%)",
            va="center",
            fontsize=7.5,
            fontweight="bold",
            color="#0F172A",
        )

    ax.set_title(
        f"Commercial BOM Cost Breakdown ({currency})  |  Subtotal: {subtotal:,.0f}  |  Grand Total: {grand:,.0f}",
        loc="left",
        fontsize=10,
        fontweight="bold",
        color="#0F172A",
        pad=10,
    )
    fig.tight_layout(pad=0.8)
    return _fig_to_png(fig)


def parse_milestone_bars(proposal: ProposalData) -> list[dict[str, Any]]:
    """Convert MilestoneRow entries into sequential/staggered start_week & duration_weeks bars."""
    rows = proposal.milestones
    if not rows:
        return [
            {"phase": "Concept & 3D Design", "start": 0, "dur": 3, "owner": "Vendor"},
            {"phase": "Procurement & Mfg", "start": 2, "dur": 5, "owner": "Vendor"},
            {"phase": "Assembly & OLP Sim", "start": 6, "dur": 4, "owner": "Vendor"},
            {"phase": "FAT Run-Off", "start": 9, "dur": 2, "owner": "Joint"},
            {"phase": "SAT & SOP Handover", "start": 11, "dur": 3, "owner": "Joint"},
        ]

    bars: list[dict[str, Any]] = []
    cursor = 0.0
    for idx, ms in enumerate(rows[:8]):
        m = re.search(r"(\d+(?:\.\d+)?)", ms.duration or "")
        dur = float(m.group(1)) if m else 2.0
        if "day" in (ms.duration or "").lower():
            dur = max(0.5, round(dur / 5.0, 1))
        elif "month" in (ms.duration or "").lower():
            dur = round(dur * 4.0, 1)
        dur = max(1.0, min(16.0, dur))

        start = cursor
        if ms.target_week:
            wm = re.search(r"(\d+)", ms.target_week)
            if wm:
                wk = max(0, int(wm.group(1)) - 1)
                start = max(0.0, float(wk))
        # Slight natural overlap after phase 1
        if idx > 0 and not ms.target_week and dur >= 2:
            start = max(0.0, cursor - 0.5)
        bars.append({"phase": ms.phase[:30], "start": start, "dur": dur, "owner": ms.owner})
        cursor = start + dur
    return bars


def generate_gantt_timeline_png(proposal: ProposalData) -> bytes:
    """Render Project Execution Gantt / Milestone Timeline PNG."""
    bars = parse_milestone_bars(proposal)
    fig = plt.figure(figsize=(9.5, 4.0), dpi=180, facecolor="#FFFFFF")
    ax = fig.add_subplot(111)

    rev = list(reversed(bars))
    y_pos = list(range(len(rev)))
    colors = ["#0F172A", "#1D4ED8", "#2563EB", "#0284C7", "#059669", "#7C3AED", "#D97706", "#334155"]

    for idx, b in enumerate(rev):
        c = colors[(len(rev) - 1 - idx) % len(colors)]
        ax.barh(idx, b["dur"], left=b["start"], height=0.55, color=c, edgecolor="none")
        ax.text(
            b["start"] + b["dur"] + 0.25,
            idx,
            f"W{int(b['start']) + 1}–W{int(b['start'] + b['dur'])} ({b['owner']})",
            va="center",
            fontsize=7.5,
            color="#334155",
        )

    ax.set_yticks(y_pos)
    ax.set_yticklabels([b["phase"] for b in rev], fontsize=8, fontweight="bold", color="#0F172A")
    max_wk = max((b["start"] + b["dur"] for b in bars), default=12)
    ax.set_xlim(0, max_wk + max(3.5, max_wk * 0.22))
    ax.set_xlabel("Project Weeks from Kickoff (PO Receipt)", fontsize=8, color="#475569")
    ax.grid(axis="x", linestyle="--", alpha=0.45, color="#CBD5E1")
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.set_title("Project Execution Gantt & Milestone Timeline", loc="left", fontsize=10.5, fontweight="bold", color="#0F172A", pad=10)

    fig.tight_layout(pad=0.8)
    return _fig_to_png(fig)
