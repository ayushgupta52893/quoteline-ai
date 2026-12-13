"""PDF/DOCX/TXT/MD Standards & Whitepaper RAG ingestion and cosine/TF-IDF retrieval."""

from __future__ import annotations

import json
import logging
import math
import re
import uuid
from collections import Counter
from pathlib import Path
from typing import Any

import numpy as np
from google import genai
from google.genai import types
from sqlalchemy.orm import Session

from config import settings
from database import DocumentChunk, ReferenceDocument
from services.file_parser import parse_rfq_file

logger = logging.getLogger(__name__)
EMBED_MODEL = "gemini-embedding-001"


def _get_embed_client() -> genai.Client | None:
    if not settings.gemini_api_key:
        return None
    return genai.Client(
        api_key=settings.gemini_api_key,
        http_options=types.HttpOptions(timeout=15_000),
    )


def chunk_text(text: str, chunk_size: int = 900, overlap: int = 150) -> list[str]:
    """Split text into overlapping ~900-char chunks with ~150-char overlap."""
    cleaned = re.sub(r"\s+", " ", (text or "")).strip()
    if not cleaned:
        return []
    if len(cleaned) <= chunk_size:
        return [cleaned]

    chunks: list[str] = []
    start = 0
    n = len(cleaned)
    while start < n:
        end = min(n, start + chunk_size)
        if end < n:
            # Break cleanly on nearest whitespace near the end of window
            space_idx = cleaned.rfind(" ", start + int(chunk_size * 0.6), end)
            if space_idx != -1:
                end = space_idx
        part = cleaned[start:end].strip()
        if part:
            chunks.append(part)
        if end >= n:
            break
        start = max(start + 1, end - overlap)
    return chunks


def _embed_single(text: str) -> list[float] | None:
    """Compute embedding vector via google-genai SDK, returning None on 429/quota/network errors."""
    try:
        client = _get_embed_client()
        if client is None:
            return None
        resp = client.models.embed_content(model=EMBED_MODEL, contents=text)
        embs = getattr(resp, "embeddings", None) or []
        if embs and getattr(embs[0], "values", None):
            return [float(v) for v in embs[0].values]
    except Exception as exc:
        logger.warning("Gemini embedding failed (%s); falling back to local TF-IDF/keyword matching.", type(exc).__name__)
        return None
    return None


def _embed_batch(texts: list[str]) -> list[list[float] | None]:
    """Attempt batch embeddings; gracefully falls back to None on 429/quota/network errors."""
    results: list[list[float] | None] = []
    try:
        client = _get_embed_client()
        if client is None:
            return [None for _ in texts]
        resp = client.models.embed_content(model=EMBED_MODEL, contents=texts)
        embs = getattr(resp, "embeddings", None) or []
        if len(embs) == len(texts):
            for e in embs:
                vals = getattr(e, "values", None)
                results.append([float(v) for v in vals] if vals else None)
            return results
    except Exception as exc:
        logger.warning("Gemini batch embedding failed (%s); storing chunks for local TF-IDF/keyword retrieval.", type(exc).__name__)
    return [None for _ in texts]


def ingest_reference_document(
    db: Session,
    filename: str,
    content_bytes: bytes,
    industry_slug: str = "general",
    doc_category: str = "standard",
    scope: str = "global_public",
) -> dict[str, Any]:
    """Parse PDF/DOCX/TXT/MD, chunk text, compute embeddings (with NULL fallback), and store in SQLite."""
    ext = Path(filename).suffix.lower().lstrip(".")
    if ext not in ("pdf", "docx", "txt", "md"):
        raise ValueError("Supported RAG formats: .pdf, .docx, .txt, .md")

    parsed = parse_rfq_file(filename, content_bytes)
    extracted = str(parsed["extracted_text"])
    chunks = chunk_text(extracted, chunk_size=900, overlap=150)
    if not chunks:
        raise ValueError(f"No readable text chunks could be extracted from '{filename}'.")

    embeddings = _embed_batch(chunks)
    embedded_count = sum(1 for e in embeddings if e is not None)

    doc_id = str(uuid.uuid4())
    doc_row = ReferenceDocument(
        id=doc_id,
        filename=filename,
        file_type=ext,
        industry_slug=(industry_slug or "general").strip(),
        doc_category=doc_category or "standard",
        scope=scope or "global_public",
        chunk_count=len(chunks),
    )
    db.add(doc_row)
    db.flush()

    for idx, (chunk_str, vec) in enumerate(zip(chunks, embeddings)):
        db.add(
            DocumentChunk(
                id=str(uuid.uuid4()),
                document_id=doc_id,
                industry_slug=(industry_slug or "general").strip(),
                chunk_index=idx,
                content=chunk_str,
                embedding_json=json.dumps(vec) if vec is not None else None,
            )
        )

    db.commit()
    db.refresh(doc_row)

    return {
        "id": doc_row.id,
        "filename": doc_row.filename,
        "file_type": doc_row.file_type,
        "industry_slug": doc_row.industry_slug,
        "doc_category": doc_row.doc_category,
        "scope": doc_row.scope,
        "chunk_count": doc_row.chunk_count,
        "embeddings_stored": embedded_count,
        "retrieval_ready": "vector+tfidf" if embedded_count > 0 else "tfidf_fallback",
        "uploaded_at": doc_row.uploaded_at.isoformat(),
    }


def list_reference_documents(db: Session, industry_slug: str = "") -> list[dict[str, Any]]:
    query = db.query(ReferenceDocument)
    if industry_slug.strip():
        query = query.filter(ReferenceDocument.industry_slug == industry_slug.strip())
    docs = query.order_by(ReferenceDocument.uploaded_at.desc()).all()
    return [
        {
            "id": d.id,
            "filename": d.filename,
            "file_type": d.file_type,
            "industry_slug": d.industry_slug,
            "doc_category": d.doc_category,
            "scope": d.scope,
            "chunk_count": d.chunk_count,
            "uploaded_at": d.uploaded_at.isoformat() if d.uploaded_at else "",
        }
        for d in docs
    ]


def delete_reference_document(db: Session, doc_id: str) -> bool:
    doc = db.query(ReferenceDocument).filter(ReferenceDocument.id == doc_id).first()
    if not doc:
        return False
    db.delete(doc)
    db.commit()
    return True


def _tokenize(text: str) -> list[str]:
    return [t for t in re.findall(r"[a-z0-9\-]{2,}", (text or "").lower())]


def _tfidf_scores(query: str, contents: list[str]) -> list[float]:
    q_tokens = _tokenize(query)
    if not q_tokens or not contents:
        return [0.0 for _ in contents]

    doc_tokens_list = [_tokenize(c) for c in contents]
    n_docs = len(doc_tokens_list)
    df: Counter[str] = Counter()
    for toks in doc_tokens_list:
        for t in set(toks):
            df[t] += 1

    q_counts = Counter(q_tokens)
    scores: list[float] = []
    q_low = query.lower().strip()
    for idx, toks in enumerate(doc_tokens_list):
        if not toks:
            scores.append(0.0)
            continue
        tf = Counter(toks)
        total_len = len(toks)
        score = 0.0
        for qt, q_freq in q_counts.items():
            if tf[qt] > 0:
                idf = math.log((n_docs + 1) / (df[qt] + 1)) + 1.0
                score += (tf[qt] / total_len) * idf * q_freq
        if q_low and len(q_low) >= 4 and q_low in contents[idx].lower():
            score += 0.5
        scores.append(score)
    return scores


def retrieve_relevant_chunks(
    db: Session,
    query: str,
    industry_slug: str = "",
    top_k: int = 5,
) -> list[dict[str, Any]]:
    """Retrieve top-k chunks via cosine similarity over embeddings, with automatic TF-IDF fallback."""
    rows = (
        db.query(DocumentChunk, ReferenceDocument)
        .join(ReferenceDocument, DocumentChunk.document_id == ReferenceDocument.id)
        .all()
    )
    if not rows:
        return []

    slug_low = (industry_slug or "").strip().lower()
    # Filter to matching industry + general global docs, or fall back to all global_public docs if none match
    filtered = [
        (c, d)
        for c, d in rows
        if (not slug_low)
        or c.industry_slug.lower() == slug_low
        or c.industry_slug.lower() in ("general", "all", "")
        or d.scope == "global_public"
    ]
    if not filtered:
        filtered = rows

    # Try vector cosine similarity when all filtered chunks have stored embeddings and query embedding succeeds
    with_vecs: list[tuple[DocumentChunk, ReferenceDocument, list[float]]] = []
    if all(c.embedding_json for c, _ in filtered):
        for c, d in filtered:
            try:
                vec = json.loads(c.embedding_json or "null")
                if isinstance(vec, list) and vec:
                    with_vecs.append((c, d, vec))
            except Exception:
                pass
    q_vec = _embed_single(query) if (len(with_vecs) == len(filtered) and query.strip()) else None

    if q_vec is not None and len(with_vecs) == len(filtered) and with_vecs:
        q_arr = np.asarray(q_vec, dtype=np.float32)
        q_norm = float(np.linalg.norm(q_arr)) or 1.0
        scored: list[tuple[float, DocumentChunk, ReferenceDocument, str]] = []
        for c, d, vec in with_vecs:
            v_arr = np.asarray(vec, dtype=np.float32)
            denom = (float(np.linalg.norm(v_arr)) * q_norm) or 1.0
            cos = float(np.dot(q_arr, v_arr) / denom)
            # Slight boost if industry_slug matches directly
            if slug_low and c.industry_slug.lower() == slug_low:
                cos += 0.08
            scored.append((cos, c, d, "cosine_embedding"))
        scored.sort(key=lambda x: x[0], reverse=True)
        top_items = scored[:top_k]
    else:
        # Local TF-IDF / keyword fallback
        contents = [c.content for c, _ in filtered]
        t_scores = _tfidf_scores(query, contents)
        scored_tf: list[tuple[float, DocumentChunk, ReferenceDocument, str]] = []
        for (c, d), sc in zip(filtered, t_scores):
            boost = 0.05 if (slug_low and c.industry_slug.lower() == slug_low) else 0.0
            scored_tf.append((sc + boost, c, d, "tfidf_fallback"))
        scored_tf.sort(key=lambda x: x[0], reverse=True)
        # Keep positive matches, or top chunks for the matching industry if query is broad
        positives = [x for x in scored_tf if x[0] > 0.0]
        top_items = (positives or scored_tf)[:top_k]

    return [
        {
            "chunk_id": c.id,
            "document_id": d.id,
            "filename": d.filename,
            "doc_category": d.doc_category,
            "industry_slug": c.industry_slug,
            "content": c.content,
            "score": round(float(sc), 4),
            "retrieval_mode": mode,
        }
        for sc, c, d, mode in top_items
    ]
