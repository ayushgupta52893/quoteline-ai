"""Branded 16:9 PowerPoint (.pptx) executive pitch deck exporter using python-pptx."""

from __future__ import annotations

import io

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN
from pptx.util import Inches, Pt

from schemas import ProposalData, SlideData
from services.visuals import (
    generate_architecture_diagram_png,
    generate_cost_breakdown_png,
    generate_gantt_timeline_png,
)

NAVY = RGBColor(0x0F, 0x17, 0x2A)
BLUE = RGBColor(0x1D, 0x4E, 0xD8)
SLATE = RGBColor(0x47, 0x55, 0x69)
LIGHT_BG = RGBColor(0xF8, 0xFA, 0xFC)
CARD_BG = RGBColor(0xEF, 0xF6, 0xFF)
BORDER_GRAY = RGBColor(0xCB, 0xD5, 0xE1)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)


def _add_footer(slide, proposal: ProposalData, page_num: int) -> None:
    identity = proposal.identity
    tb = slide.shapes.add_textbox(Inches(0.5), Inches(7.05), Inches(12.3), Inches(0.3))
    tf = tb.text_frame
    p = tf.paragraphs[0]
    r = p.add_run()
    r.text = f"{identity.sender_company}  |  {identity.client_name or 'Client'}  |  {identity.proposal_ref}  |  {identity.watermark_text}  |  Slide {page_num}"
    r.font.size = Pt(9)
    r.font.color.rgb = SLATE


def _add_header_band(slide, title: str, subtitle: str, watermark: str) -> None:
    band = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(13.333), Inches(1.15))
    band.fill.solid()
    band.fill.fore_color.rgb = NAVY
    band.line.fill.background()

    tb = slide.shapes.add_textbox(Inches(0.6), Inches(0.18), Inches(9.5), Inches(0.85))
    tf = tb.text_frame
    tf.word_wrap = True
    p1 = tf.paragraphs[0]
    r1 = p1.add_run()
    r1.text = title
    r1.font.size = Pt(22)
    r1.font.bold = True
    r1.font.color.rgb = WHITE

    if subtitle:
        p2 = tf.add_paragraph()
        r2 = p2.add_run()
        r2.text = subtitle
        r2.font.size = Pt(11)
        r2.font.color.rgb = RGBColor(0x93, 0xC5, 0xFD)

    wm_box = slide.shapes.add_textbox(Inches(10.1), Inches(0.32), Inches(2.8), Inches(0.4))
    wp = wm_box.text_frame.paragraphs[0]
    wp.alignment = PP_ALIGN.RIGHT
    wr = wp.add_run()
    wr.text = watermark
    wr.font.size = Pt(9.5)
    wr.font.bold = True
    wr.font.color.rgb = RGBColor(0xFC, 0xA5, 0xA5)


def _render_bullets(slide, bullets: list[str], top: float = 1.45, left: float = 0.6, width: float = 12.1, height: float = 5.2, font_size: int = 14) -> None:
    tb = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(height))
    tf = tb.text_frame
    tf.word_wrap = True
    for idx, b in enumerate(bullets[:8]):
        p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
        p.space_after = Pt(10)
        r = p.add_run()
        r.text = f"▪  {b}"
        r.font.size = Pt(font_size)
        r.font.color.rgb = NAVY


def _resolve_visual_type(sdata: SlideData) -> str:
    vt = (sdata.visual_type or "none").lower()
    if vt != "none":
        return vt
    lay = (sdata.layout or "").lower()
    mapping = {
        "kpis": "kpi_cards",
        "diagram": "cell_architecture",
        "architecture": "cell_architecture",
        "matrix": "compliance_grid",
        "compliance": "compliance_grid",
        "gantt": "gantt_timeline",
        "timeline": "gantt_timeline",
        "chart": "bom_breakdown",
        "commercial": "bom_breakdown",
    }
    return mapping.get(lay, "none")


def _render_slide_body(slide, sdata: SlideData, proposal: ProposalData) -> None:
    visual = _resolve_visual_type(sdata)

    # Two-column layout for all visual slides: Left 45% bullets, Right 55% visual/diagram/chart
    if visual == "cell_architecture":
        _render_bullets(slide, sdata.bullets, top=1.45, left=0.55, width=5.4, height=5.2, font_size=13)
        arch_png = generate_architecture_diagram_png(proposal)
        slide.shapes.add_picture(io.BytesIO(arch_png), Inches(6.15), Inches(1.45), width=Inches(6.65))
        return

    if visual == "gantt_timeline":
        _render_bullets(slide, sdata.bullets, top=1.45, left=0.55, width=5.4, height=5.2, font_size=13)
        gantt_png = generate_gantt_timeline_png(proposal)
        slide.shapes.add_picture(io.BytesIO(gantt_png), Inches(6.15), Inches(1.45), width=Inches(6.65))
        return

    if visual == "bom_breakdown":
        _render_bullets(slide, sdata.bullets, top=1.45, left=0.55, width=5.4, height=5.2, font_size=13)
        cost_png = generate_cost_breakdown_png(proposal)
        slide.shapes.add_picture(io.BytesIO(cost_png), Inches(6.15), Inches(1.45), width=Inches(6.65))
        return

    if visual == "kpi_cards":
        _render_bullets(slide, sdata.bullets, top=1.45, left=0.55, width=5.4, height=5.2, font_size=13)
        cards = (sdata.kpis or [])[:4]
        if not cards:
            cards_data = [
                ("Readiness", f"{proposal.readiness_score}%"),
                ("Compliance Clauses", f"{len(proposal.compliance_matrix)}"),
                ("BOM Items", f"{len(proposal.bom_items)}"),
                ("Milestones", f"{len(proposal.milestones)}"),
            ]
        else:
            cards_data = [(k.label, k.value) for k in cards]
        for idx, (lbl, val) in enumerate(cards_data[:4]):
            col = idx % 2
            row = idx // 2
            x = 6.25 + col * 3.3
            y = 1.5 + row * 2.25
            box = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(x), Inches(y), Inches(3.1), Inches(1.95))
            box.fill.solid()
            box.fill.fore_color.rgb = CARD_BG
            box.line.color.rgb = BLUE
            tf = box.text_frame
            tf.word_wrap = True
            p1 = tf.paragraphs[0]
            p1.alignment = PP_ALIGN.CENTER
            r1 = p1.add_run()
            r1.text = val
            r1.font.size = Pt(24)
            r1.font.bold = True
            r1.font.color.rgb = BLUE
            p2 = tf.add_paragraph()
            p2.alignment = PP_ALIGN.CENTER
            r2 = p2.add_run()
            r2.text = lbl
            r2.font.size = Pt(11)
            r2.font.color.rgb = SLATE
        return

    if visual == "compliance_grid":
        _render_bullets(slide, sdata.bullets, top=1.45, left=0.55, width=5.4, height=5.2, font_size=13)
        counts = {"Compliant": 0, "Partial": 0, "Deviation": 0, "Clarification Required": 0}
        for row in proposal.compliance_matrix:
            counts[row.status] = counts.get(row.status, 0) + 1
        for idx, (label, cnt) in enumerate(counts.items()):
            col = idx % 2
            row = idx // 2
            x = 6.25 + col * 3.3
            y = 1.5 + row * 2.25
            box = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(x), Inches(y), Inches(3.1), Inches(1.95))
            box.fill.solid()
            box.fill.fore_color.rgb = LIGHT_BG
            box.line.color.rgb = BORDER_GRAY
            tf = box.text_frame
            tf.word_wrap = True
            p1 = tf.paragraphs[0]
            p1.alignment = PP_ALIGN.CENTER
            r1 = p1.add_run()
            r1.text = str(cnt)
            r1.font.size = Pt(26)
            r1.font.bold = True
            r1.font.color.rgb = NAVY
            p2 = tf.add_paragraph()
            p2.alignment = PP_ALIGN.CENTER
            r2 = p2.add_run()
            r2.text = label
            r2.font.size = Pt(11)
            r2.font.color.rgb = SLATE
        return

    _render_bullets(slide, sdata.bullets)


def generate_pptx(proposal: ProposalData) -> bytes:
    """Render ProposalData slides into a 16:9 PowerPoint presentation."""
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank_layout = prs.slide_layouts[6]

    slides = proposal.slides or []
    identity = proposal.identity

    if not slides:
        s = prs.slides.add_slide(blank_layout)
        _add_header_band(s, proposal.title, f"Prepared for {identity.client_name or 'Client'}", identity.watermark_text)
        _render_bullets(s, [proposal.executive_summary or "Executive summary pending review."])
        _add_footer(s, proposal, 1)

    for idx, sdata in enumerate(slides, start=1):
        slide = prs.slides.add_slide(blank_layout)
        if sdata.layout in ("cover", "title"):
            bg = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(13.333), Inches(7.5))
            bg.fill.solid()
            bg.fill.fore_color.rgb = NAVY
            bg.line.fill.background()

            tb = slide.shapes.add_textbox(Inches(0.9), Inches(1.6), Inches(11.5), Inches(4.5))
            tf = tb.text_frame
            tf.word_wrap = True
            p0 = tf.paragraphs[0]
            r0 = p0.add_run()
            r0.text = identity.watermark_text or "CONFIDENTIAL — DRAFT"
            r0.font.size = Pt(12)
            r0.font.bold = True
            r0.font.color.rgb = RGBColor(0xFC, 0xA5, 0xA5)

            p1 = tf.add_paragraph()
            p1.space_before = Pt(14)
            r1 = p1.add_run()
            r1.text = sdata.title or proposal.title
            r1.font.size = Pt(34)
            r1.font.bold = True
            r1.font.color.rgb = WHITE

            p2 = tf.add_paragraph()
            p2.space_before = Pt(12)
            r2 = p2.add_run()
            r2.text = (
                sdata.subtitle
                or f"Prepared for {identity.client_name or 'Client Organization'}  |  {identity.sender_company}  |  Ref: {identity.proposal_ref}"
            )
            r2.font.size = Pt(16)
            r2.font.color.rgb = RGBColor(0x93, 0xC5, 0xFD)

            if sdata.bullets:
                p3 = tf.add_paragraph()
                p3.space_before = Pt(20)
                r3 = p3.add_run()
                r3.text = "  •  ".join(sdata.bullets[:4])
                r3.font.size = Pt(12)
                r3.font.color.rgb = RGBColor(0xCB, 0xD5, 0xE1)
        else:
            _add_header_band(slide, sdata.title, sdata.subtitle, identity.watermark_text)
            _render_slide_body(slide, sdata, proposal)
            _add_footer(slide, proposal, idx)

        if sdata.speaker_notes:
            slide.notes_slide.notes_text_frame.text = sdata.speaker_notes

    buf = io.BytesIO()
    prs.save(buf)
    return buf.getvalue()
