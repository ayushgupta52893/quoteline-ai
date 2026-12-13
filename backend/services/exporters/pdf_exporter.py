"""Print-ready corporate PDF (.pdf) exporter with watermark & sign-off block via reportlab."""

from __future__ import annotations

import io
from datetime import datetime, timezone
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Image as RLImage, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from schemas import ClientResearchResult, ProposalData
from services.visuals import (
    generate_architecture_diagram_png,
    generate_cost_breakdown_png,
    generate_gantt_timeline_png,
)

NAVY = colors.HexColor("#0F172A")
BLUE = colors.HexColor("#1D4ED8")
SLATE = colors.HexColor("#475569")
LIGHT_BG = colors.HexColor("#F1F5F9")
BORDER_GRAY = colors.HexColor("#CBD5E1")
WARN_BG = colors.HexColor("#FEF3C7")
CLARIFY_BG = colors.HexColor("#FEE2E2")


def _draw_page_chrome(canvas, doc, proposal: ProposalData) -> None:
    """Draw subtle diagonal watermark and header/footer on every PDF page."""
    identity = proposal.identity
    width, height = A4
    canvas.saveState()

    # Diagonal watermark
    wm_text = identity.watermark_text or "CONFIDENTIAL — DRAFT"
    opacity = max(0.04, min(0.35, float(identity.watermark_opacity or 0.12)))
    canvas.setFillColorRGB(0.55, 0.12, 0.12)
    try:
        canvas.setFillAlpha(opacity)
    except Exception:
        pass
    canvas.translate(width / 2, height / 2)
    canvas.rotate(38)
    canvas.setFont("Helvetica-Bold", 38)
    canvas.drawCentredString(0, 0, wm_text[:40])
    canvas.restoreState()

    # Header & Footer
    canvas.saveState()
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(SLATE)
    canvas.drawString(18 * mm, height - 12 * mm, f"{identity.sender_company}  |  Ref: {identity.proposal_ref}")
    canvas.drawRightString(width - 18 * mm, height - 12 * mm, wm_text)
    canvas.setStrokeColor(BORDER_GRAY)
    canvas.line(18 * mm, height - 14 * mm, width - 18 * mm, height - 14 * mm)

    canvas.line(18 * mm, 14 * mm, width - 18 * mm, 14 * mm)
    canvas.drawString(18 * mm, 9.5 * mm, f"Prepared for {identity.client_name or 'Client Organization'} — QuoteLine AI")
    canvas.drawRightString(width - 18 * mm, 9.5 * mm, f"Page {canvas.getPageNumber()}")
    canvas.restoreState()


def generate_pdf(proposal: ProposalData, client_research: ClientResearchResult | None = None) -> bytes:
    """Render ProposalData into a styled, watermarked A4 PDF document."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=20 * mm,
        bottomMargin=20 * mm,
        title=proposal.title,
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "QLTitle",
        parent=styles["Title"],
        fontName="Helvetica-Bold",
        fontSize=20,
        leading=25,
        textColor=NAVY,
        spaceAfter=6,
    )
    h1_style = ParagraphStyle(
        "QLH1",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=13,
        leading=17,
        textColor=NAVY,
        spaceBefore=12,
        spaceAfter=5,
    )
    h2_style = ParagraphStyle(
        "QLH2",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=11,
        leading=14,
        textColor=BLUE,
        spaceBefore=8,
        spaceAfter=4,
    )
    body_style = ParagraphStyle(
        "QLBody",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9.5,
        leading=13.5,
        textColor=colors.HexColor("#1E293B"),
        spaceAfter=5,
    )
    cell_style = ParagraphStyle(
        "QLCell",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=8,
        leading=10.5,
        textColor=colors.HexColor("#1E293B"),
    )

    story = []
    identity = proposal.identity
    date_label = identity.date_str or datetime.now(timezone.utc).strftime("%Y-%m-%d")

    story.append(Paragraph(escape(identity.watermark_text or "CONFIDENTIAL — DRAFT"), h2_style))
    story.append(Spacer(1, 6))
    story.append(Paragraph(escape(proposal.title), title_style))
    story.append(
        Paragraph(
            escape(
                f"Prepared For: {identity.client_name or 'Client Organization'}  |  Industry: {proposal.custom_industry_name or proposal.industry_mode.replace('_', ' ').title()}"
            ),
            body_style,
        )
    )
    story.append(Spacer(1, 10))

    meta_data = [
        ["Sender Organization", escape(identity.sender_company), "Proposal Ref", escape(identity.proposal_ref)],
        ["Client Organization", escape(identity.client_name or "[CLARIFICATION REQUIRED]"), "Issue Date", escape(date_label)],
        ["Currency", escape(identity.currency), "Readiness Score", f"{proposal.readiness_score}%"],
    ]
    meta_tbl = Table(meta_data, colWidths=[34 * mm, 55 * mm, 32 * mm, 53 * mm])
    meta_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), LIGHT_BG),
                ("BACKGROUND", (2, 0), (2, -1), LIGHT_BG),
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("GRID", (0, 0), (-1, -1), 0.5, BORDER_GRAY),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(meta_tbl)
    story.append(Spacer(1, 12))

    # Executive Summary
    story.append(Paragraph("Executive Summary", h1_style))
    story.append(Paragraph(escape(proposal.executive_summary or "Executive summary pending review."), body_style))

    if client_research:
        enabled_themes = [wt for wt in client_research.win_themes if wt.enabled]
        if enabled_themes:
            story.append(Paragraph("Client-Aligned Win Themes", h2_style))
            for wt in enabled_themes:
                story.append(Paragraph(f"• <b>{escape(wt.title)}:</b> {escape(wt.description)}", body_style))

    # Numbered Sections
    for sec in proposal.word_sections:
        story.append(Paragraph(escape(f"{sec.number} {sec.title}".strip()), h1_style))
        for para_text in (sec.content or "").split("\n\n"):
            if para_text.strip():
                story.append(Paragraph(escape(para_text.strip()).replace("\n", "<br/>"), body_style))
        if sec.callout:
            bg = CLARIFY_BG if sec.callout_type == "clarification" else (WARN_BG if sec.callout_type == "warning" else LIGHT_BG)
            ctbl = Table([[Paragraph(f"<b>Note:</b> {escape(sec.callout)}", cell_style)]], colWidths=[174 * mm])
            ctbl.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, -1), bg),
                        ("BOX", (0, 0), (-1, -1), 0.6, BORDER_GRAY),
                        ("PADDING", (0, 0), (-1, -1), 6),
                    ]
                )
            )
            story.append(ctbl)
            story.append(Spacer(1, 6))

    # Architecture Diagram
    story.append(Paragraph("System & Cell Architecture Diagram", h1_style))
    story.append(RLImage(io.BytesIO(generate_architecture_diagram_png(proposal)), width=172 * mm, height=72 * mm))
    story.append(Spacer(1, 8))

    # Compliance Matrix
    if proposal.compliance_matrix:
        story.append(PageBreak())
        story.append(Paragraph("Compliance & Standards Matrix", h1_style))
        cdata = [["Clause", "Category", "Requirement", "Status", "Remarks"]]
        for row in proposal.compliance_matrix:
            cdata.append(
                [
                    Paragraph(escape(row.clause_id), cell_style),
                    Paragraph(escape(row.category), cell_style),
                    Paragraph(escape(row.requirement), cell_style),
                    Paragraph(escape(row.status), cell_style),
                    Paragraph(escape(row.remarks), cell_style),
                ]
            )
        ctbl = Table(cdata, colWidths=[18 * mm, 26 * mm, 58 * mm, 28 * mm, 44 * mm], repeatRows=1)
        ctbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, 0), 8.5),
                    ("GRID", (0, 0), (-1, -1), 0.4, BORDER_GRAY),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("PADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        story.append(ctbl)
        story.append(Spacer(1, 10))

    # BOM & Commercial Costing
    if proposal.bom_items:
        story.append(Paragraph(f"BOM & Commercial Schedule ({escape(identity.currency)})", h1_style))
        bdata = [["Item #", "Description", "Specification", "Qty", "Unit Cost", "Extended"]]
        subtotal = 0.0
        for it in proposal.bom_items:
            ext = round(it.qty * it.unit_cost, 2)
            subtotal += ext
            bdata.append(
                [
                    Paragraph(escape(it.item_no), cell_style),
                    Paragraph(escape(it.item), cell_style),
                    Paragraph(escape(it.specification), cell_style),
                    Paragraph(f"{it.qty:g} {escape(it.unit)}", cell_style),
                    Paragraph(f"{it.unit_cost:,.2f}", cell_style),
                    Paragraph(f"{ext:,.2f}", cell_style),
                ]
            )
        cont = subtotal * (proposal.contingency_percent / 100.0)
        tax = (subtotal + cont) * (proposal.tax_rate_percent / 100.0)
        grand = subtotal + cont + tax
        bdata.append(["", "", "", "", Paragraph("<b>Subtotal</b>", cell_style), Paragraph(f"<b>{subtotal:,.2f}</b>", cell_style)])
        bdata.append(["", "", "", "", Paragraph(f"<b>Contingency ({proposal.contingency_percent:g}%)</b>", cell_style), Paragraph(f"<b>{cont:,.2f}</b>", cell_style)])
        bdata.append(["", "", "", "", Paragraph(f"<b>Tax ({proposal.tax_rate_percent:g}%)</b>", cell_style), Paragraph(f"<b>{tax:,.2f}</b>", cell_style)])
        bdata.append(["", "", "", "", Paragraph(f"<b>Grand Total ({escape(identity.currency)})</b>", cell_style), Paragraph(f"<b>{grand:,.2f}</b>", cell_style)])

        btbl = Table(bdata, colWidths=[14 * mm, 38 * mm, 52 * mm, 20 * mm, 25 * mm, 25 * mm], repeatRows=1)
        btbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("GRID", (0, 0), (-1, -1), 0.4, BORDER_GRAY),
                    ("BACKGROUND", (4, -4), (5, -1), LIGHT_BG),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("PADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        story.append(btbl)
        story.append(Spacer(1, 8))
        story.append(RLImage(io.BytesIO(generate_cost_breakdown_png(proposal)), width=170 * mm, height=76 * mm))
        story.append(Spacer(1, 10))

    # Milestones
    if proposal.milestones:
        story.append(Paragraph("Project Schedule & Milestones", h1_style))
        mdata = [["Phase", "Duration", "Key Deliverable", "Owner"]]
        for ms in proposal.milestones:
            mdata.append(
                [
                    Paragraph(escape(ms.phase), cell_style),
                    Paragraph(escape(ms.duration), cell_style),
                    Paragraph(escape(ms.deliverable), cell_style),
                    Paragraph(escape(ms.owner), cell_style),
                ]
            )
        mtbl = Table(mdata, colWidths=[40 * mm, 24 * mm, 78 * mm, 32 * mm], repeatRows=1)
        mtbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("GRID", (0, 0), (-1, -1), 0.4, BORDER_GRAY),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("PADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        story.append(mtbl)
        story.append(Spacer(1, 8))
    story.append(RLImage(io.BytesIO(generate_gantt_timeline_png(proposal)), width=172 * mm, height=72 * mm))
    story.append(Spacer(1, 10))

    # Governance
    for title_txt, items in [
        ("Key Assumptions", proposal.assumptions),
        ("Explicit Exclusions", proposal.exclusions),
        ("Open Items — [CLARIFICATION REQUIRED]", proposal.clarifications_required),
    ]:
        if items:
            story.append(Paragraph(title_txt, h1_style))
            for item in items:
                story.append(Paragraph(f"• {escape(item)}", body_style))

    # Sign-Off Block
    story.append(Spacer(1, 12))
    story.append(Paragraph("Commercial Sign-Off & Approval", h1_style))
    sig_tbl = Table(
        [
            [f"For {escape(identity.sender_company)}", f"For {escape(identity.client_name or 'Client Organization')}"],
            ["Signature: ____________________\nName / Title:\nDate:", "Signature: ____________________\nName / Title:\nDate:"],
        ],
        colWidths=[87 * mm, 87 * mm],
    )
    sig_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), LIGHT_BG),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("GRID", (0, 0), (-1, -1), 0.5, BORDER_GRAY),
                ("PADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    story.append(sig_tbl)

    doc.build(
        story,
        onFirstPage=lambda c, d: _draw_page_chrome(c, d, proposal),
        onLaterPages=lambda c, d: _draw_page_chrome(c, d, proposal),
    )
    return buf.getvalue()
