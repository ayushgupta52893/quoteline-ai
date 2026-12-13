"""Multi-sheet Excel (.xlsx) workbook exporter with real Excel formulas and status formatting."""

from __future__ import annotations

import io

from openpyxl import Workbook
from openpyxl.drawing.image import Image as XLImage
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

from schemas import ProposalData
from services.visuals import generate_cost_breakdown_png, generate_gantt_timeline_png

HEADER_FILL = PatternFill("solid", fgColor="0F172A")
SUBHEADER_FILL = PatternFill("solid", fgColor="E2E8F0")
TOTAL_FILL = PatternFill("solid", fgColor="EFF6FF")

STATUS_FILLS = {
    "Compliant": PatternFill("solid", fgColor="DCFCE7"),
    "Partial": PatternFill("solid", fgColor="FEF3C7"),
    "Deviation": PatternFill("solid", fgColor="FEE2E2"),
    "Clarification Required": PatternFill("solid", fgColor="FFEDD5"),
}

THIN_BORDER = Border(
    left=Side(style="thin", color="CBD5E1"),
    right=Side(style="thin", color="CBD5E1"),
    top=Side(style="thin", color="CBD5E1"),
    bottom=Side(style="thin", color="CBD5E1"),
)


def _style_banner(ws, title: str, subtitle: str, col_span: int) -> None:
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=col_span)
    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=col_span)
    ws["A1"] = title
    ws["A1"].font = Font(name="Calibri", size=14, bold=True, color="0F172A")
    ws["A2"] = subtitle
    ws["A2"].font = Font(name="Calibri", size=10, italic=True, color="475569")
    ws.row_dimensions[1].height = 24
    ws.row_dimensions[2].height = 18


def _style_header_row(ws, row_idx: int, headers: list[str]) -> None:
    ws.row_dimensions[row_idx].height = 24
    for col_idx, text in enumerate(headers, start=1):
        cell = ws.cell(row=row_idx, column=col_idx, value=text)
        cell.fill = HEADER_FILL
        cell.font = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = THIN_BORDER


def _auto_fit_columns(ws, min_width: int = 12, max_width: int = 48) -> None:
    for col in ws.columns:
        col_letter = get_column_letter(col[0].column)
        longest = min_width
        for cell in col:
            if cell.row <= 2:
                continue
            val = str(cell.value or "")
            if val.startswith("="):
                val = "1,234,567.89"
            longest = max(longest, min(max_width, len(val) + 4))
        ws.column_dimensions[col_letter].width = longest


def generate_xlsx(proposal: ProposalData) -> bytes:
    """Render Compliance Matrix, BOM & Commercial Costing (with live formulas), and Milestones."""
    wb = Workbook()
    identity = proposal.identity
    banner_sub = f"{identity.sender_company}  |  Client: {identity.client_name or 'TBD'}  |  Ref: {identity.proposal_ref}  |  {identity.watermark_text}"

    # --- Sheet 1: Compliance Matrix ---
    ws_comp = wb.active
    ws_comp.title = "Compliance Matrix"
    _style_banner(ws_comp, f"{proposal.title} — Compliance Matrix", banner_sub, 6)
    _style_header_row(ws_comp, 4, ["Clause ID", "Category", "Requirement", "Status", "Technical Remarks", "Risk Level"])
    ws_comp.freeze_panes = "A5"

    for idx, row in enumerate(proposal.compliance_matrix, start=5):
        vals = [row.clause_id, row.category, row.requirement, row.status, row.remarks, row.risk_level]
        for c_idx, val in enumerate(vals, start=1):
            cell = ws_comp.cell(row=idx, column=c_idx, value=val)
            cell.border = THIN_BORDER
            cell.alignment = Alignment(vertical="top", wrap_text=True)
            cell.font = Font(name="Calibri", size=10)
            if c_idx == 4:
                cell.fill = STATUS_FILLS.get(row.status, STATUS_FILLS["Clarification Required"])
                cell.font = Font(name="Calibri", size=10, bold=True)
                cell.alignment = Alignment(horizontal="center", vertical="top", wrap_text=True)
        ws_comp.row_dimensions[idx].height = 28
    _auto_fit_columns(ws_comp)

    # --- Sheet 2: BOM & Commercial Costing ---
    ws_bom = wb.create_sheet("BOM & Costing")
    _style_banner(ws_bom, f"Bill of Materials & Commercial Costing ({identity.currency})", banner_sub, 8)
    _style_header_row(
        ws_bom,
        4,
        ["Item No", "Item", "Specification", "Category", "Qty", "Unit", f"Unit Cost ({identity.currency})", f"Extended Cost ({identity.currency})"],
    )
    ws_bom.freeze_panes = "A5"

    start_row = 5
    for idx, item in enumerate(proposal.bom_items, start=start_row):
        ws_bom.cell(row=idx, column=1, value=item.item_no)
        ws_bom.cell(row=idx, column=2, value=item.item)
        ws_bom.cell(row=idx, column=3, value=item.specification)
        ws_bom.cell(row=idx, column=4, value=item.category)
        ws_bom.cell(row=idx, column=5, value=float(item.qty))
        ws_bom.cell(row=idx, column=6, value=item.unit)
        ws_bom.cell(row=idx, column=7, value=float(item.unit_cost))
        ws_bom.cell(row=idx, column=8, value=f"=E{idx}*G{idx}")

        for c_idx in range(1, 9):
            cell = ws_bom.cell(row=idx, column=c_idx)
            cell.border = THIN_BORDER
            cell.font = Font(name="Calibri", size=10)
            cell.alignment = Alignment(vertical="center", wrap_text=True)
        ws_bom.cell(row=idx, column=5).number_format = "#,##0.##"
        ws_bom.cell(row=idx, column=7).number_format = "#,##0.00"
        ws_bom.cell(row=idx, column=8).number_format = "#,##0.00"
        ws_bom.row_dimensions[idx].height = 24

    last_item_row = max(start_row, start_row + len(proposal.bom_items) - 1)
    subtotal_row = last_item_row + 2
    cont_row = subtotal_row + 1
    tax_row = subtotal_row + 2
    grand_row = subtotal_row + 3

    if proposal.bom_items:
        sum_formula = f"=SUM(H{start_row}:H{last_item_row})"
    else:
        sum_formula = "=0"

    totals_spec = [
        (subtotal_row, "Subtotal (Base Scope)", sum_formula),
        (cont_row, f"Contingency ({proposal.contingency_percent:g}%)", f"=H{subtotal_row}*{proposal.contingency_percent / 100.0}"),
        (tax_row, f"Tax / Duties ({proposal.tax_rate_percent:g}%)", f"=(H{subtotal_row}+H{cont_row})*{proposal.tax_rate_percent / 100.0}"),
        (grand_row, f"Grand Total ({identity.currency})", f"=H{subtotal_row}+H{cont_row}+H{tax_row}"),
    ]
    for r_idx, label, formula in totals_spec:
        lbl_cell = ws_bom.cell(row=r_idx, column=7, value=label)
        val_cell = ws_bom.cell(row=r_idx, column=8, value=formula)
        for c in (lbl_cell, val_cell):
            c.border = THIN_BORDER
            c.fill = TOTAL_FILL if r_idx == grand_row else SUBHEADER_FILL
            c.font = Font(name="Calibri", size=10, bold=True, color="0F172A")
        val_cell.number_format = "#,##0.00"
        ws_bom.row_dimensions[r_idx].height = 22
    _auto_fit_columns(ws_bom)
    cost_img = XLImage(io.BytesIO(generate_cost_breakdown_png(proposal)))
    cost_img.width = 680
    cost_img.height = 310
    ws_bom.add_image(cost_img, f"A{grand_row + 2}")

    # --- Sheet 3: Process & OEE ---
    ws_oee = wb.create_sheet("Process & OEE")
    _style_banner(ws_oee, "Process Performance & OEE Targets", banner_sub, 4)
    _style_header_row(ws_oee, 4, ["Parameter", "Target Value", "Basis / Standard", "Verification Method"])
    ws_oee.freeze_panes = "A5"
    oee_rows = [
        ("Industry Domain", proposal.custom_industry_name or proposal.industry_mode.replace("_", " ").title(), "Rulebook Pack", "Design Freeze"),
        ("Overall Equipment Effectiveness (OEE)", ">= 85%", "Automotive BIW / Automation Benchmark", "8-Hour Production Run-Off"),
        ("Functional Safety Compliance", "ISO 10218-2 / ISO 13849-1 PL d-e", "Mandatory Safety Envelope", "SISTEMA + Safety Sign-Off"),
        ("Repeatability / MSA Gage R&R", "<= 10% (or +/- 0.05 mm)", "AIAG MSA 4th Ed. / ASME Y14.5", "CMM & 30-Part Trial"),
        ("Planned Validation Gates", f"{len(proposal.milestones)} Phases", "FAT -> Delivery -> SAT -> SOP", "Joint Acceptance Checklist"),
    ]
    for idx, rvals in enumerate(oee_rows, start=5):
        for c_idx, val in enumerate(rvals, start=1):
            c = ws_oee.cell(row=idx, column=c_idx, value=val)
            c.border = THIN_BORDER
            c.font = Font(name="Calibri", size=10, bold=(c_idx == 1))
            c.alignment = Alignment(vertical="center", wrap_text=True)
        ws_oee.row_dimensions[idx].height = 24
    _auto_fit_columns(ws_oee)

    # --- Sheet 4: Schedule & Milestones ---
    ws_ms = wb.create_sheet("Project Schedule")
    _style_banner(ws_ms, "Project Schedule & Delivery Milestones", banner_sub, 5)
    _style_header_row(ws_ms, 4, ["Phase", "Duration", "Target Week", "Key Deliverable", "Owner"])
    ws_ms.freeze_panes = "A5"
    for idx, ms in enumerate(proposal.milestones, start=5):
        for c_idx, val in enumerate([ms.phase, ms.duration, ms.target_week or "-", ms.deliverable, ms.owner], start=1):
            cell = ws_ms.cell(row=idx, column=c_idx, value=val)
            cell.border = THIN_BORDER
            cell.font = Font(name="Calibri", size=10)
            cell.alignment = Alignment(vertical="top", wrap_text=True)
        ws_ms.row_dimensions[idx].height = 24
    _auto_fit_columns(ws_ms)
    gantt_img = XLImage(io.BytesIO(generate_gantt_timeline_png(proposal)))
    gantt_img.width = 680
    gantt_img.height = 290
    ws_ms.add_image(gantt_img, f"A{max(6, 5 + len(proposal.milestones) + 1)}")

    # --- Sheet 4: Governance (Assumptions, Exclusions, Clarifications) ---
    ws_gov = wb.create_sheet("Assumptions & Exclusions")
    _style_banner(ws_gov, "Commercial & Technical Governance Log", banner_sub, 2)
    _style_header_row(ws_gov, 4, ["Type", "Clause / Statement"])
    gov_rows: list[tuple[str, str]] = (
        [("Assumption", a) for a in proposal.assumptions]
        + [("Exclusion", e) for e in proposal.exclusions]
        + [("[CLARIFICATION REQUIRED]", c) for c in proposal.clarifications_required]
    )
    for idx, (kind, text) in enumerate(gov_rows, start=5):
        c1 = ws_gov.cell(row=idx, column=1, value=kind)
        c2 = ws_gov.cell(row=idx, column=2, value=text)
        c1.border = THIN_BORDER
        c2.border = THIN_BORDER
        c1.font = Font(name="Calibri", size=10, bold=True)
        c2.font = Font(name="Calibri", size=10)
        c2.alignment = Alignment(wrap_text=True, vertical="top")
        if "CLARIFICATION" in kind:
            c1.fill = STATUS_FILLS["Clarification Required"]
        ws_gov.row_dimensions[idx].height = 24
    _auto_fit_columns(ws_gov, min_width=18, max_width=70)

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
