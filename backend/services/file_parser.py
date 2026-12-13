"""Extract normalized text and tables from uploaded RFQ documents (.pdf, .xlsx, .docx, .txt, .md)."""

from __future__ import annotations

import io
from pathlib import Path

from docx import Document as DocxDocument
from openpyxl import load_workbook
from pypdf import PdfReader

MAX_EXTRACTED_CHARS = 24000
SUPPORTED_EXTENSIONS = {".pdf", ".xlsx", ".xlsm", ".docx", ".txt", ".md", ".csv"}


def parse_rfq_file(filename: str, content: bytes) -> dict[str, str | int]:
    """Parse an uploaded RFQ file into normalized text and extraction metadata."""
    ext = Path(filename).suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise ValueError(
            f"Unsupported file type '{ext}'. Supported formats: .pdf, .xlsx, .docx, .txt, .md, .csv"
        )
    if not content:
        raise ValueError("Uploaded file is empty.")

    try:
        if ext == ".pdf":
            text, meta = _parse_pdf(content)
        elif ext in {".xlsx", ".xlsm"}:
            text, meta = _parse_xlsx(content)
        elif ext == ".docx":
            text, meta = _parse_docx(content)
        else:
            text, meta = _parse_text(content)
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError(f"Could not read '{filename}': {exc}") from exc

    cleaned = text.strip()
    if not cleaned:
        raise ValueError(
            f"No readable text was found inside '{filename}'. If it is a scanned PDF, please paste key text or upload a text-based document."
        )

    truncated = False
    if len(cleaned) > MAX_EXTRACTED_CHARS:
        cleaned = cleaned[:MAX_EXTRACTED_CHARS] + "\n\n[...Truncated after 24,000 characters for context efficiency...]"
        truncated = True

    return {
        "filename": filename,
        "extension": ext,
        "char_count": len(cleaned),
        "summary_meta": meta,
        "truncated": "yes" if truncated else "no",
        "extracted_text": cleaned,
    }


def _parse_pdf(content: bytes) -> tuple[str, str]:
    reader = PdfReader(io.BytesIO(content))
    pages: list[str] = []
    for idx, page in enumerate(reader.pages, start=1):
        page_text = page.extract_text() or ""
        if page_text.strip():
            pages.append(f"--- Page {idx} ---\n{page_text.strip()}")
    return "\n\n".join(pages), f"{len(reader.pages)} PDF page(s)"


def _parse_xlsx(content: bytes) -> tuple[str, str]:
    wb = load_workbook(io.BytesIO(content), data_only=True, read_only=True)
    sheets_out: list[str] = []
    for sheet_name in wb.sheetnames:
        ws = wb[sheet_name]
        rows_out: list[str] = []
        for row in ws.iter_rows(values_only=True):
            cells = [str(c).strip() if c is not None else "" for c in row]
            if any(cells):
                rows_out.append(" | ".join(cells))
            if len(rows_out) >= 250:
                rows_out.append("[...sheet row limit reached...]")
                break
        if rows_out:
            sheets_out.append(f"=== Sheet: {sheet_name} ===\n" + "\n".join(rows_out))
    wb.close()
    return "\n\n".join(sheets_out), f"{len(wb.sheetnames)} Excel sheet(s)"


def _parse_docx(content: bytes) -> tuple[str, str]:
    doc = DocxDocument(io.BytesIO(content))
    parts: list[str] = []
    for para in doc.paragraphs:
        if para.text.strip():
            parts.append(para.text.strip())
    for t_idx, table in enumerate(doc.tables, start=1):
        table_lines: list[str] = [f"--- Table {t_idx} ---"]
        for row in table.rows:
            cells = [cell.text.strip().replace("\n", " ") for cell in row.cells]
            if any(cells):
                table_lines.append(" | ".join(cells))
        if len(table_lines) > 1:
            parts.append("\n".join(table_lines))
    return "\n\n".join(parts), f"{len(doc.paragraphs)} paragraph(s), {len(doc.tables)} table(s)"


def _parse_text(content: bytes) -> tuple[str, str]:
    try:
        text = content.decode("utf-8")
    except UnicodeDecodeError:
        text = content.decode("latin-1", errors="replace")
    return text, f"{len(text.splitlines())} line(s)"
