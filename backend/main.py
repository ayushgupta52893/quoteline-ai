"""FastAPI entrypoint for QuoteLine AI backend."""

from __future__ import annotations

import json
import re
import uuid
from contextlib import asynccontextmanager
from typing import Any

from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from sqlalchemy.orm import Session
from sqlalchemy.orm.exc import ObjectDeletedError

from config import settings
from database import (
    ChatMessage,
    ChatThread,
    ClientResearchRecord,
    ProposalRecord,
    get_db,
    init_db,
)
from schemas import (
    AgentTurnResponse,
    ChatRequest,
    ClientResearchRequest,
    ClientResearchResult,
    ExportRequest,
    FeedbackLearnRequest,
    HeatmapDimension,
    LearnRequest,
    MemoryCreateRequest,
    MemoryResponse,
    MemoryUpdateRequest,
    ProposalData,
    ResearchIndustryRequest,
    ThreadUpdateRequest,
    TokenUsage,
    WelcomeRequest,
)
from services.exporters.docx_exporter import generate_docx
from services.exporters.pdf_exporter import generate_pdf
from services.exporters.pptx_exporter import generate_pptx
from services.exporters.xlsx_exporter import generate_xlsx
from services.file_parser import parse_rfq_file
from services.gemini_service import (
    GeminiConfigError,
    GeminiServiceError,
    apply_proposal_patch,
    extract_learned_rules,
    generate_welcome_turn,
    load_rulebook,
    research_client,
    run_chat_turn,
    synthesize_custom_industry,
)
from services.memory_service import (
    create_memory,
    delete_memory,
    extract_and_save_feedback_rules,
    get_relevant_memories,
    list_memories,
    update_memory,
)
from services.rag_service import (
    delete_reference_document,
    ingest_reference_document,
    list_reference_documents,
    retrieve_relevant_chunks,
)
from services.research_agent import (
    get_learning_catalog,
    get_playbook_by_slug_or_name,
    research_industry_playbook,
    slugify_industry,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="QuoteLine AI API",
    description="Agentic Multi-Format RFQ & Proposal Engineering Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?|https://.*\.(vercel\.app|pages\.dev|onrender\.com)",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _cors_headers(request: Request | None) -> dict[str, str]:
    if request is None:
        return {}
    origin = request.headers.get("origin")
    if not origin:
        return {}
    return {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Credentials": "true",
        "Access-Control-Allow-Methods": "*",
        "Access-Control-Allow-Headers": "*",
    }


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"detail": f"Internal server error: {exc}"},
        headers=_cors_headers(request),
    )


def _safe_filename(name: str, ext: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", name or "QuoteLine_Proposal").strip("_")
    return f"{slug[:60]}.{ext}"


@app.get("/health")
def health_check():
    configured = settings.configured_providers
    return {
        "status": "ok",
        "service": "quoteline-ai-backend",
        "mode": settings.llm_provider,
        "configured_providers": configured,
        "gemini_configured": "gemini" in configured,
        "model": settings.active_primary_model,
        "pro_model": settings.gemini_pro_model,
    }


@app.get("/api/rulebooks/{industry_mode}")
def get_rulebook(industry_mode: str, custom_industry_name: str = ""):
    return load_rulebook(industry_mode, custom_industry_name)


@app.post("/api/custom-industry")
def build_custom_industry(payload: dict[str, str]):
    name = (payload.get("industry_name") or "").strip()
    if not name:
        raise HTTPException(status_code=400, detail="industry_name is required")
    try:
        return synthesize_custom_industry(name)
    except GeminiConfigError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except GeminiServiceError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


# --- Thread & Workspace Persistence Endpoints ---


@app.get("/api/threads")
def list_threads(q: str = "", db: Session = Depends(get_db)):
    query = db.query(ChatThread)
    if q.strip():
        query = query.filter(ChatThread.title.ilike(f"%{q.strip()}%"))
    threads = query.order_by(ChatThread.updated_at.desc()).all()
    return [
        {
            "id": t.id,
            "title": t.title,
            "industry_mode": t.industry_mode,
            "custom_industry_name": t.custom_industry_name,
            "client_name": t.client_name,
            "stage": t.stage,
            "updated_at": t.updated_at.isoformat(),
        }
        for t in threads
    ]


@app.post("/api/threads")
def create_thread(payload: ThreadUpdateRequest | None = None, db: Session = Depends(get_db)):
    thread = ChatThread(
        id=str(uuid.uuid4()),
        title=(payload.title if payload and payload.title else "New Proposal Bid"),
        industry_mode=(payload.industry_mode if payload and payload.industry_mode else "robotics"),
        custom_industry_name=(payload.custom_industry_name if payload and payload.custom_industry_name else ""),
        client_name=(payload.client_name if payload and payload.client_name else ""),
        stage=(payload.stage if payload and payload.stage else "discovery"),
    )
    db.add(thread)
    db.commit()
    return {
        "id": thread.id,
        "title": thread.title,
        "industry_mode": thread.industry_mode,
        "custom_industry_name": thread.custom_industry_name,
        "client_name": thread.client_name,
        "stage": thread.stage,
        "updated_at": thread.updated_at.isoformat(),
    }


@app.get("/api/threads/{thread_id}")
def get_thread_detail(thread_id: str, db: Session = Depends(get_db)):
    thread = db.query(ChatThread).filter(ChatThread.id == thread_id).first()
    if not thread:
        raise HTTPException(status_code=404, detail="Thread not found")
    msgs = (
        db.query(ChatMessage)
        .filter(ChatMessage.thread_id == thread_id)
        .order_by(ChatMessage.created_at.asc())
        .all()
    )
    prop_rec = db.query(ProposalRecord).filter(ProposalRecord.thread_id == thread_id).first()
    res_rec = db.query(ClientResearchRecord).filter(ClientResearchRecord.thread_id == thread_id).first()

    return {
        "thread": {
            "id": thread.id,
            "title": thread.title,
            "industry_mode": thread.industry_mode,
            "custom_industry_name": thread.custom_industry_name,
            "client_name": thread.client_name,
            "stage": thread.stage,
            "updated_at": thread.updated_at.isoformat(),
        },
        "messages": [
            {
                "id": m.id,
                "role": m.role,
                "content": m.content,
                "metadata": json.loads(m.metadata_json or "{}"),
                "created_at": m.created_at.isoformat(),
            }
            for m in msgs
        ],
        "proposal": json.loads(prop_rec.proposal_json) if prop_rec and prop_rec.proposal_json else None,
        "original_draft": json.loads(prop_rec.original_draft_json) if prop_rec and prop_rec.original_draft_json else None,
        "client_research": json.loads(res_rec.research_json) if res_rec and res_rec.research_json else None,
    }


def _apply_thread_update_in_tx(db: Session, thread_id: str, payload: ThreadUpdateRequest) -> None:
    thread = db.query(ChatThread).filter(ChatThread.id == thread_id).first()
    if not thread:
        thread = ChatThread(id=thread_id)
        db.add(thread)
        db.flush()

    if payload.title is not None:
        thread.title = payload.title
    if payload.industry_mode is not None:
        thread.industry_mode = payload.industry_mode
    if payload.custom_industry_name is not None:
        thread.custom_industry_name = payload.custom_industry_name
    if payload.client_name is not None:
        thread.client_name = payload.client_name
    if payload.stage is not None:
        thread.stage = payload.stage

    if payload.proposal is not None:
        prop_rec = db.query(ProposalRecord).filter(ProposalRecord.thread_id == thread_id).first()
        serialized = json.dumps(payload.proposal.model_dump())
        if not prop_rec:
            prop_rec = ProposalRecord(
                thread_id=thread_id,
                proposal_json=serialized,
                original_draft_json=serialized,
                readiness_score=payload.proposal.readiness_score,
            )
            db.add(prop_rec)
        else:
            prop_rec.proposal_json = serialized
            prop_rec.readiness_score = payload.proposal.readiness_score

    if payload.client_research is not None:
        res_rec = db.query(ClientResearchRecord).filter(ClientResearchRecord.thread_id == thread_id).first()
        serialized_res = json.dumps(payload.client_research.model_dump())
        if not res_rec:
            res_rec = ClientResearchRecord(
                thread_id=thread_id,
                client_name=payload.client_research.client_name,
                research_json=serialized_res,
            )
            db.add(res_rec)
        else:
            res_rec.client_name = payload.client_research.client_name
            res_rec.research_json = serialized_res

    db.commit()


@app.put("/api/threads/{thread_id}")
def update_thread(thread_id: str, payload: ThreadUpdateRequest, db: Session = Depends(get_db)):
    try:
        _apply_thread_update_in_tx(db, thread_id, payload)
    except ObjectDeletedError:
        db.rollback()
        _apply_thread_update_in_tx(db, thread_id, payload)
    return {"status": "saved", "thread_id": thread_id}


@app.delete("/api/threads/{thread_id}")
def delete_thread(thread_id: str, db: Session = Depends(get_db)):
    thread = db.query(ChatThread).filter(ChatThread.id == thread_id).first()
    if not thread:
        raise HTTPException(status_code=404, detail="Thread not found")
    db.delete(thread)
    db.commit()
    return {"status": "deleted", "thread_id": thread_id}


# --- AI Copilot, RFQ Upload, Grounded Research & Self-Learning ---


@app.post("/api/upload-rfq")
async def upload_rfq(file: UploadFile = File(...)):
    content = await file.read()
    try:
        parsed = parse_rfq_file(file.filename or "rfq.txt", content)
        return parsed
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/research-client", response_model=ClientResearchResult)
def api_research_client(payload: ClientResearchRequest, request: Request, db: Session = Depends(get_db)):
    if not payload.client_name.strip():
        return JSONResponse(status_code=400, content={"detail": "client_name is required"}, headers=_cors_headers(request))
    try:
        result = research_client(
            client_name=payload.client_name.strip(),
            plant_location=payload.plant_location.strip(),
            industry_mode=payload.industry_mode,
            custom_industry_name=payload.custom_industry_name,
        )

        if payload.thread_id:
            try:
                thread = db.query(ChatThread).filter(ChatThread.id == payload.thread_id).first()
                if thread:
                    thread.client_name = payload.client_name.strip()
                    res_rec = db.query(ClientResearchRecord).filter(ClientResearchRecord.thread_id == payload.thread_id).first()
                    serialized = json.dumps(result.model_dump())
                    if not res_rec:
                        res_rec = ClientResearchRecord(
                            thread_id=payload.thread_id,
                            client_name=result.client_name,
                            research_json=serialized,
                        )
                        db.add(res_rec)
                    else:
                        res_rec.client_name = result.client_name
                        res_rec.research_json = serialized
                    db.commit()
            except ObjectDeletedError:
                db.rollback()

        return result
    except GeminiConfigError as exc:
        db.rollback()
        return JSONResponse(status_code=503, content={"detail": str(exc)}, headers=_cors_headers(request))
    except GeminiServiceError as exc:
        db.rollback()
        return JSONResponse(status_code=502, content={"detail": str(exc)}, headers=_cors_headers(request))
    except Exception as exc:
        db.rollback()
        return JSONResponse(status_code=500, content={"detail": f"Research error: {exc}"}, headers=_cors_headers(request))


def _needs_auto_draft(payload: ChatRequest) -> bool:
    """Return True if preview is requested or proposal holds placeholder content with context available."""
    if payload.force_draft:
        return True
    msg_low = payload.message.lower()
    is_preview_req = any(
        tok in msg_low
        for tok in ("preview", ".docx", ".xlsx", ".pptx", ".pdf", "word", "excel", "powerpoint", "slides")
    )
    has_placeholder = (
        payload.proposal is None
        or len(payload.proposal.word_sections) == 0
        or payload.proposal.executive_summary.startswith("Start a conversation, upload an RFQ")
    )
    has_context = bool(payload.history or payload.rfq_context or len(payload.message.strip()) > 25)
    return is_preview_req and has_placeholder and has_context


@app.post("/api/draft", response_model=AgentTurnResponse)
def api_draft(payload: ChatRequest, request: Request, db: Session = Depends(get_db)):
    """Force-draft and hydrate a full ProposalData payload from active conversation or RFQ context."""
    try:
        payload.force_draft = True
        return api_chat(payload, request, db)
    except Exception as exc:
        return JSONResponse(status_code=500, content={"detail": f"Draft error: {exc}"}, headers=_cors_headers(request))


@app.post("/api/chat/welcome", response_model=AgentTurnResponse)
def api_chat_welcome(payload: WelcomeRequest | None = None, request: Request = None, db: Session = Depends(get_db)):
    """Generate a live Gemini salutation and 4-option onboarding turn."""
    req = payload or WelcomeRequest()
    return api_chat(
        ChatRequest(
            thread_id=req.thread_id,
            message="",
            mode="welcome",
            industry_mode=req.industry_mode,
            custom_industry_name=req.custom_industry_name,
        ),
        request,
        db,
    )


def _persist_chat_turn(
    db: Session,
    *,
    thread_id: str,
    is_welcome: bool,
    user_message: str,
    assistant_msg_text: str,
    meta_out: dict[str, Any],
    industry_mode: str,
    custom_industry_name: str,
    detected_client: str | None,
    stage: str,
    updated_proposal: ProposalData,
    should_save_proposal: bool,
) -> None:
    """Re-query ChatThread after an external LLM call and upsert cleanly (recreating if missing/deleted)."""
    default_title = "New Proposal Bid" if is_welcome else (user_message[:64].strip() or "New Proposal Bid")
    resolved_title = updated_proposal.title[:120] if updated_proposal.title else default_title

    for attempt in range(2):
        try:
            thread = db.query(ChatThread).filter(ChatThread.id == thread_id).first()
            if thread is None:
                thread = ChatThread(
                    id=thread_id,
                    title=resolved_title,
                    industry_mode=industry_mode,
                    custom_industry_name=updated_proposal.custom_industry_name or custom_industry_name,
                    client_name=str(detected_client or ""),
                    stage=stage,
                )
                db.add(thread)
                db.flush()
            else:
                if detected_client:
                    thread.client_name = str(detected_client)
                thread.stage = stage
                thread.industry_mode = industry_mode
                thread.custom_industry_name = updated_proposal.custom_industry_name or custom_industry_name
                if updated_proposal.title and thread.title == "New Proposal Bid":
                    thread.title = updated_proposal.title[:120]

            if not is_welcome and user_message.strip():
                db.add(ChatMessage(thread_id=thread_id, role="user", content=user_message, metadata_json="{}"))
            db.add(
                ChatMessage(
                    thread_id=thread_id,
                    role="assistant",
                    content=assistant_msg_text,
                    metadata_json=json.dumps(meta_out),
                )
            )

            if should_save_proposal:
                prop_rec = db.query(ProposalRecord).filter(ProposalRecord.thread_id == thread_id).first()
                serialized = json.dumps(updated_proposal.model_dump())
                if not prop_rec:
                    prop_rec = ProposalRecord(
                        thread_id=thread_id,
                        proposal_json=serialized,
                        original_draft_json=serialized,
                        readiness_score=updated_proposal.readiness_score,
                    )
                    db.add(prop_rec)
                else:
                    prop_rec.proposal_json = serialized
                    if not prop_rec.original_draft_json or prop_rec.original_draft_json == "{}":
                        prop_rec.original_draft_json = serialized
                    prop_rec.readiness_score = updated_proposal.readiness_score

            db.commit()
            return
        except ObjectDeletedError:
            db.rollback()
            if attempt == 1:
                raise


@app.post("/api/chat", response_model=AgentTurnResponse)
def api_chat(payload: ChatRequest, request: Request, db: Session = Depends(get_db)):
    try:
        is_welcome = payload.mode == "welcome"
        effective_force_draft = False if is_welcome else _needs_auto_draft(payload)
        thread_id = (payload.thread_id or "").strip() or str(uuid.uuid4())

        # Extract plain Python values before any external LLM API call (never hold ORM instances across await/LLM)
        existing_thread = db.query(ChatThread).filter(ChatThread.id == thread_id).first()
        thread_client_name = str(existing_thread.client_name or "") if existing_thread else ""
        thread_custom_industry_name = str(existing_thread.custom_industry_name or "") if existing_thread else ""
        existing_thread = None

        history_plain = [h.model_dump() for h in payload.history]
        proposal_client_name = str(payload.proposal.identity.client_name or "") if payload.proposal else ""
        proposal_custom_industry = str(payload.proposal.custom_industry_name or "") if payload.proposal else ""
        research_client_name = str(payload.client_research.client_name or "") if payload.client_research else ""

        if is_welcome:
            raw_turn = generate_welcome_turn(
                industry_mode=payload.industry_mode,
                custom_industry_name=payload.custom_industry_name,
            )
        else:
            client_name = research_client_name or proposal_client_name or thread_client_name
            active_custom_name = (
                payload.custom_industry_name
                or proposal_custom_industry
                or thread_custom_industry_name
                or ""
            )
            active_slug = (
                slugify_industry(active_custom_name)
                if active_custom_name
                else payload.industry_mode
            )

            # 1) Load matching IndustryPlaybook (auto-research custom unresearched domain once on the fly)
            playbook = get_playbook_by_slug_or_name(db, active_custom_name or payload.industry_mode)
            if (
                not playbook
                and payload.industry_mode == "custom"
                and active_custom_name.strip()
            ):
                try:
                    playbook = research_industry_playbook(
                        db,
                        industry_name=active_custom_name.strip(),
                        group_entity="Custom",
                        segment=active_custom_name.strip(),
                    )
                except Exception:
                    db.rollback()
                    playbook = None

            if playbook and playbook.get("slug"):
                active_slug = str(playbook["slug"])

            # 2) Retrieve top-5 RAG document chunks
            rag_query = f"{payload.message} {active_custom_name} {payload.rfq_context[:400]}".strip()
            rag_chunks = retrieve_relevant_chunks(
                db,
                query=rag_query,
                industry_slug=active_slug,
                top_k=5,
            )

            # 3) Retrieve matching rules from memories & increment times_applied, converting to plain dicts
            mem_rows = get_relevant_memories(
                db,
                client_name=client_name,
                industry_mode=payload.industry_mode,
                industry_slug=active_slug,
                increment_applied=True,
            )
            memories = [
                {
                    "category": str(m.category),
                    "client_name": str(m.client_name),
                    "industry_mode": str(m.industry_mode),
                    "rule_text": str(m.rule_text),
                }
                for m in mem_rows
            ]

            raw_turn = run_chat_turn(
                message=payload.message,
                industry_mode=payload.industry_mode,
                custom_industry_name=active_custom_name,
                history=history_plain,
                proposal=payload.proposal,
                client_research=payload.client_research,
                memories=memories,
                force_draft=effective_force_draft,
                rfq_context=payload.rfq_context,
                playbook=playbook,
                rag_chunks=rag_chunks,
            )

        heatmap_objs: list[HeatmapDimension] = []
        for item in raw_turn.get("heatmap_scores", []):
            if isinstance(item, dict):
                try:
                    sc = int(float(item.get("score", 0)))
                except (TypeError, ValueError):
                    sc = 0
                heatmap_objs.append(
                    HeatmapDimension(
                        key=str(item.get("key", "scope")),
                        label=str(item.get("label", "Scope")),
                        score=max(0, min(100, sc)),
                        captured_fields=[str(x) for x in (item.get("captured_fields") or [])],
                        missing_fields=[str(x) for x in (item.get("missing_fields") or [])],
                    )
                )

        stage = raw_turn.get("stage", "discovery")
        if stage not in ("discovery", "research", "confirm_draft", "format_showcase", "approved"):
            stage = "discovery"

        try:
            readiness = max(0, min(100, int(float(raw_turn.get("readiness_score", 0) or 0))))
        except (TypeError, ValueError):
            readiness = 0
        patch = raw_turn.get("proposal_patch")

        updated_proposal = apply_proposal_patch(
            payload.proposal,
            patch if isinstance(patch, dict) else None,
            payload.industry_mode,
            payload.custom_industry_name,
        )
        updated_proposal.readiness_score = readiness or updated_proposal.readiness_score
        if heatmap_objs:
            updated_proposal.heatmap = heatmap_objs

        detected_client = raw_turn.get("detected_client_name") or updated_proposal.identity.client_name

        tok_raw = raw_turn.get("token_usage") or {}
        tok_obj = TokenUsage(
            model=str(tok_raw.get("model") or settings.active_primary_model),
            input_tokens=int(tok_raw.get("input_tokens") or 0),
            output_tokens=int(tok_raw.get("output_tokens") or 0),
            total_tokens=int(tok_raw.get("total_tokens") or 0),
            powered_by=str(tok_raw.get("powered_by") or tok_raw.get("provider") or "AI"),
            provider=str(tok_raw.get("provider") or ""),
        )

        assistant_msg_text = str(raw_turn.get("assistant_message", ""))
        meta_out: dict[str, Any] = {
            "stage": stage,
            "quick_replies": raw_turn.get("quick_replies", []),
            "captured_summary": raw_turn.get("captured_summary", []),
            "missing_summary": raw_turn.get("missing_summary", []),
            "requires_confirmation": bool(raw_turn.get("requires_confirmation", False)),
            "token_usage": tok_obj.model_dump(),
        }

        _persist_chat_turn(
            db,
            thread_id=thread_id,
            is_welcome=is_welcome,
            user_message=payload.message,
            assistant_msg_text=assistant_msg_text,
            meta_out=meta_out,
            industry_mode=payload.industry_mode,
            custom_industry_name=payload.custom_industry_name,
            detected_client=str(detected_client) if detected_client else None,
            stage=stage,
            updated_proposal=updated_proposal,
            should_save_proposal=bool(patch or payload.proposal or heatmap_objs),
        )

        raw_mem = raw_turn.get("suggested_memory_rule")
        safe_mem = None
        if isinstance(raw_mem, dict) and raw_mem.get("rule_text"):
            cat = raw_mem.get("category", "Industry Standard")
            if cat not in ("Client-Specific", "Industry Standard", "Writing Style"):
                cat = "Industry Standard"
            safe_mem = {
                "category": cat,
                "client_name": str(raw_mem.get("client_name") or ""),
                "industry_mode": str(raw_mem.get("industry_mode") or payload.industry_mode),
                "rule_text": str(raw_mem.get("rule_text")),
            }

        return AgentTurnResponse(
            thread_id=thread_id,
            assistant_message=assistant_msg_text,
            stage=stage,
            quick_replies=[str(x) for x in (raw_turn.get("quick_replies") or [])][:4],
            should_trigger_research=bool(raw_turn.get("should_trigger_research", False)),
            detected_client_name=raw_turn.get("detected_client_name"),
            captured_summary=[str(x) for x in (raw_turn.get("captured_summary") or [])],
            missing_summary=[str(x) for x in (raw_turn.get("missing_summary") or [])],
            heatmap_scores=heatmap_objs,
            readiness_score=readiness,
            proposal_patch=updated_proposal.model_dump() if (patch or heatmap_objs) else None,
            suggested_memory_rule=safe_mem,
            requires_confirmation=bool(raw_turn.get("requires_confirmation", False)),
            token_usage=tok_obj,
        )
    except GeminiConfigError as exc:
        db.rollback()
        return JSONResponse(status_code=503, content={"detail": str(exc)}, headers=_cors_headers(request))
    except GeminiServiceError as exc:
        db.rollback()
        return JSONResponse(status_code=502, content={"detail": str(exc)}, headers=_cors_headers(request))
    except Exception as exc:
        db.rollback()
        return JSONResponse(status_code=500, content={"detail": f"Chat error: {exc}"}, headers=_cors_headers(request))


def _to_memory_response(r) -> MemoryResponse:
    return MemoryResponse(
        id=r.id,
        scope=r.scope,
        category=r.category,
        client_name=r.client_name,
        industry_mode=r.industry_mode,
        industry_slug=getattr(r, "industry_slug", "") or "",
        rule_text=r.rule_text,
        source=r.source,
        source_type=getattr(r, "source_type", "manual") or "manual",
        confidence=float(getattr(r, "confidence", 1.0) or 1.0),
        times_applied=int(getattr(r, "times_applied", 0) or 0),
        created_at=r.created_at.isoformat(),
    )


@app.post("/api/learn")
def api_learn(payload: LearnRequest, db: Session = Depends(get_db)):
    try:
        extracted = extract_learned_rules(
            original_proposal=payload.original_proposal,
            edited_proposal=payload.edited_proposal,
            client_name=payload.client_name,
            industry_mode=payload.industry_mode,
        )
    except GeminiConfigError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except GeminiServiceError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    saved_rules: list[MemoryResponse] = []
    for item in extracted:
        created = create_memory(
            db,
            MemoryCreateRequest(
                category=item["category"],  # type: ignore[arg-type]
                scope=item["scope"],  # type: ignore[arg-type]
                client_name=payload.client_name if item["category"] == "Client-Specific" else "",
                industry_mode=payload.industry_mode if item["category"] == "Industry Standard" else "",
                industry_slug=payload.industry_mode,
                rule_text=item["rule_text"],
                source="diff_learn",
                source_type="edit_feedback",
            ),
        )
        saved_rules.append(_to_memory_response(created))
    return {"learned_count": len(saved_rules), "rules": saved_rules}


# --- Self-Learning Engine: LTTS/L&T Playbooks, RAG Ingestion & Edit Feedback ---


@app.get("/api/learning/catalog")
def api_learning_catalog(db: Session = Depends(get_db)):
    return {"catalog": get_learning_catalog(db)}


@app.post("/api/learning/research-industry")
def api_learning_research_industry(payload: ResearchIndustryRequest, request: Request, db: Session = Depends(get_db)):
    if not payload.industry_name.strip():
        return JSONResponse(status_code=400, content={"detail": "industry_name is required"}, headers=_cors_headers(request))
    try:
        return research_industry_playbook(
            db,
            industry_name=payload.industry_name.strip(),
            group_entity=payload.group_entity,
            segment=payload.segment.strip(),
        )
    except GeminiConfigError as exc:
        return JSONResponse(status_code=503, content={"detail": str(exc)}, headers=_cors_headers(request))
    except GeminiServiceError as exc:
        return JSONResponse(status_code=502, content={"detail": str(exc)}, headers=_cors_headers(request))
    except Exception as exc:
        return JSONResponse(status_code=500, content={"detail": f"Industry research error: {exc}"}, headers=_cors_headers(request))


@app.post("/api/learning/upload-document")
async def api_learning_upload_document(
    request: Request,
    file: UploadFile = File(...),
    industry_slug: str = Form("general"),
    doc_category: str = Form("standard"),
    scope: str = Form("global_public"),
    db: Session = Depends(get_db),
):
    content = await file.read()
    try:
        return ingest_reference_document(
            db=db,
            filename=file.filename or "reference.txt",
            content_bytes=content,
            industry_slug=industry_slug,
            doc_category=doc_category,
            scope=scope,
        )
    except ValueError as exc:
        return JSONResponse(status_code=400, content={"detail": str(exc)}, headers=_cors_headers(request))
    except Exception as exc:
        return JSONResponse(status_code=500, content={"detail": f"Document ingestion error: {exc}"}, headers=_cors_headers(request))


@app.get("/api/learning/documents")
def api_learning_documents(industry_slug: str = "", db: Session = Depends(get_db)):
    return {"documents": list_reference_documents(db, industry_slug=industry_slug)}


@app.delete("/api/learning/documents/{doc_id}")
def api_learning_delete_document(doc_id: str, db: Session = Depends(get_db)):
    ok = delete_reference_document(db, doc_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Reference document not found")
    return {"status": "deleted", "id": doc_id}


@app.post("/api/learning/feedback")
def api_learning_feedback(payload: FeedbackLearnRequest, request: Request, db: Session = Depends(get_db)):
    if not payload.edited_text.strip():
        return JSONResponse(status_code=400, content={"detail": "edited_text is required"}, headers=_cors_headers(request))
    try:
        res = extract_and_save_feedback_rules(
            db=db,
            original_text=payload.original_text,
            edited_text=payload.edited_text,
            industry_slug=payload.industry_slug,
            section_name=payload.section_name,
        )
        return {
            "learned_count": res["learned_count"],
            "skipped_duplicates": res["skipped_duplicates"],
            "rules": [_to_memory_response(r) for r in res["rules"]],
            "token_usage": res["token_usage"],
        }
    except GeminiConfigError as exc:
        return JSONResponse(status_code=503, content={"detail": str(exc)}, headers=_cors_headers(request))
    except GeminiServiceError as exc:
        return JSONResponse(status_code=502, content={"detail": str(exc)}, headers=_cors_headers(request))
    except Exception as exc:
        return JSONResponse(status_code=500, content={"detail": f"Feedback learning error: {exc}"}, headers=_cors_headers(request))


# --- Scoped Memory CRUD ---


@app.get("/api/memories", response_model=list[MemoryResponse])
def api_list_memories(
    client_name: str = "",
    industry_mode: str = "",
    category: str = "",
    industry_slug: str = "",
    db: Session = Depends(get_db),
):
    rows = list_memories(
        db,
        client_name=client_name,
        industry_mode=industry_mode,
        category=category,
        industry_slug=industry_slug,
    )
    return [_to_memory_response(r) for r in rows]


@app.post("/api/memories", response_model=MemoryResponse)
def api_create_memory(payload: MemoryCreateRequest, db: Session = Depends(get_db)):
    row = create_memory(db, payload)
    return _to_memory_response(row)


@app.put("/api/memories/{memory_id}", response_model=MemoryResponse)
def api_update_memory(memory_id: str, payload: MemoryUpdateRequest, db: Session = Depends(get_db)):
    row = update_memory(db, memory_id, payload)
    if not row:
        raise HTTPException(status_code=404, detail="Memory rule not found")
    return _to_memory_response(row)


@app.delete("/api/memories/{memory_id}")
def api_delete_memory(memory_id: str, db: Session = Depends(get_db)):
    ok = delete_memory(db, memory_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Memory rule not found")
    return {"status": "deleted", "id": memory_id}


# --- Native Binary Exporters ---


@app.post("/api/export/docx")
def export_docx(payload: ExportRequest):
    data = generate_docx(payload.proposal, payload.client_research)
    fname = _safe_filename(payload.proposal.identity.proposal_ref or payload.proposal.title, "docx")
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


@app.post("/api/export/xlsx")
def export_xlsx(payload: ExportRequest):
    data = generate_xlsx(payload.proposal)
    fname = _safe_filename(payload.proposal.identity.proposal_ref or payload.proposal.title, "xlsx")
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


@app.post("/api/export/pptx")
def export_pptx(payload: ExportRequest):
    data = generate_pptx(payload.proposal)
    fname = _safe_filename(payload.proposal.identity.proposal_ref or payload.proposal.title, "pptx")
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.presentationml.presentation",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


@app.post("/api/export/pdf")
def export_pdf(payload: ExportRequest):
    data = generate_pdf(payload.proposal, payload.client_research)
    fname = _safe_filename(payload.proposal.identity.proposal_ref or payload.proposal.title, "pdf")
    return Response(
        content=data,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )
