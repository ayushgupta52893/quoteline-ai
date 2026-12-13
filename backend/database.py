"""SQLAlchemy database engine, session management, and persistence models."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Generator

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    create_engine,
    inspect,
    text,
)
from sqlalchemy.orm import Session, declarative_base, relationship, sessionmaker

from config import settings


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _new_id() -> str:
    return str(uuid.uuid4())


connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}
engine = create_engine(settings.database_url, connect_args=connect_args, future=True)
SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    expire_on_commit=False,
    bind=engine,
    future=True,
)
Base = declarative_base()


class ChatThread(Base):
    """Persisted proposal conversation thread."""

    __tablename__ = "chat_threads"

    id = Column(String(64), primary_key=True, default=_new_id)
    title = Column(String(255), nullable=False, default="New Proposal Bid")
    industry_mode = Column(String(64), nullable=False, default="robotics")
    custom_industry_name = Column(String(128), nullable=False, default="")
    client_name = Column(String(255), nullable=False, default="")
    stage = Column(String(64), nullable=False, default="discovery")
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    messages = relationship("ChatMessage", back_populates="thread", cascade="all, delete-orphan")
    proposal = relationship("ProposalRecord", back_populates="thread", uselist=False, cascade="all, delete-orphan")
    research = relationship("ClientResearchRecord", back_populates="thread", uselist=False, cascade="all, delete-orphan")


class ChatMessage(Base):
    """Individual message turn inside a proposal conversation."""

    __tablename__ = "chat_messages"

    id = Column(String(64), primary_key=True, default=_new_id)
    thread_id = Column(String(64), ForeignKey("chat_threads.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(String(32), nullable=False)  # user | assistant | system
    content = Column(Text, nullable=False, default="")
    metadata_json = Column(Text, nullable=False, default="{}")
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    thread = relationship("ChatThread", back_populates="messages")


class ProposalRecord(Base):
    """Latest structured ProposalData JSON state for a thread."""

    __tablename__ = "proposals"

    id = Column(String(64), primary_key=True, default=_new_id)
    thread_id = Column(String(64), ForeignKey("chat_threads.id", ondelete="CASCADE"), unique=True, nullable=False)
    proposal_json = Column(Text, nullable=False, default="{}")
    original_draft_json = Column(Text, nullable=False, default="{}")
    readiness_score = Column(Integer, nullable=False, default=0)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    thread = relationship("ChatThread", back_populates="proposal")


class ClientResearchRecord(Base):
    """Cached Google Search Grounding intelligence for a thread/client."""

    __tablename__ = "client_research"

    id = Column(String(64), primary_key=True, default=_new_id)
    thread_id = Column(String(64), ForeignKey("chat_threads.id", ondelete="CASCADE"), unique=True, nullable=False)
    client_name = Column(String(255), nullable=False, default="")
    research_json = Column(Text, nullable=False, default="{}")
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    thread = relationship("ChatThread", back_populates="research")


class MemoryRule(Base):
    """Scoped procedural memory learned from user edits, research, and explicit preferences."""

    __tablename__ = "memories"

    id = Column(String(64), primary_key=True, default=_new_id)
    scope = Column(String(32), nullable=False, default="global")  # client | industry | style | global
    client_name = Column(String(255), nullable=False, default="")
    industry_mode = Column(String(64), nullable=False, default="")
    category = Column(String(64), nullable=False, default="Industry Standard")  # Client-Specific | Industry Standard | Writing Style
    rule_text = Column(Text, nullable=False)
    source = Column(String(64), nullable=False, default="manual")  # diff_learn | manual | chat | edit_feedback | auto_research
    source_type = Column(String(32), nullable=False, default="manual")  # manual | edit_feedback | auto_research
    industry_slug = Column(String(128), nullable=False, default="")
    confidence = Column(Float, nullable=False, default=1.0)
    times_applied = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)


class IndustryPlaybook(Base):
    """Self-learned domain playbooks across public LTTS, L&T, and Custom verticals."""

    __tablename__ = "industry_playbooks"

    id = Column(String(64), primary_key=True, default=_new_id)
    slug = Column(String(128), unique=True, nullable=False, index=True)
    name = Column(String(255), nullable=False)
    group_entity = Column(String(32), nullable=False, default="Custom")  # LTTS | L&T | Custom
    segment = Column(String(255), nullable=False, default="")
    heatmap_dimensions_json = Column(Text, nullable=False, default="[]")
    standards_json = Column(Text, nullable=False, default="[]")
    bom_template_json = Column(Text, nullable=False, default="[]")
    schedule_phases_json = Column(Text, nullable=False, default="[]")
    win_themes_json = Column(Text, nullable=False, default="[]")
    sources_json = Column(Text, nullable=False, default="[]")
    last_researched_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    auto_learned = Column(Boolean, nullable=False, default=True)


class ReferenceDocument(Base):
    """Public standards, whitepapers, and spec guides uploaded for RAG retrieval."""

    __tablename__ = "reference_documents"

    id = Column(String(64), primary_key=True, default=_new_id)
    filename = Column(String(255), nullable=False)
    file_type = Column(String(16), nullable=False)  # pdf | docx | txt | md
    industry_slug = Column(String(128), nullable=False, default="general", index=True)
    doc_category = Column(String(32), nullable=False, default="standard")  # standard | whitepaper | spec_guide | template
    scope = Column(String(32), nullable=False, default="global_public")  # global_public | thread_only
    chunk_count = Column(Integer, nullable=False, default=0)
    uploaded_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    chunks = relationship("DocumentChunk", back_populates="document", cascade="all, delete-orphan")


class DocumentChunk(Base):
    """Chunked text and optional embedding vector for RAG similarity retrieval."""

    __tablename__ = "document_chunks"

    id = Column(String(64), primary_key=True, default=_new_id)
    document_id = Column(String(64), ForeignKey("reference_documents.id", ondelete="CASCADE"), nullable=False, index=True)
    industry_slug = Column(String(128), nullable=False, default="general", index=True)
    chunk_index = Column(Integer, nullable=False, default=0)
    content = Column(Text, nullable=False)
    embedding_json = Column(Text, nullable=True)

    document = relationship("ReferenceDocument", back_populates="chunks")


def init_db() -> None:
    """Create database tables and safely migrate new columns on existing SQLite tables."""
    Base.metadata.create_all(bind=engine)
    inspector = inspect(engine)
    if "memories" in inspector.get_table_names():
        existing_cols = {col["name"] for col in inspector.get_columns("memories")}
        migrations = [
            ("source_type", "ALTER TABLE memories ADD COLUMN source_type VARCHAR(32) NOT NULL DEFAULT 'manual'"),
            ("industry_slug", "ALTER TABLE memories ADD COLUMN industry_slug VARCHAR(128) NOT NULL DEFAULT ''"),
            ("confidence", "ALTER TABLE memories ADD COLUMN confidence FLOAT NOT NULL DEFAULT 1.0"),
            ("times_applied", "ALTER TABLE memories ADD COLUMN times_applied INTEGER NOT NULL DEFAULT 0"),
        ]
        with engine.begin() as conn:
            for col_name, ddl in migrations:
                if col_name not in existing_cols:
                    conn.execute(text(ddl))


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding an isolated per-request transactional DB session."""
    db = SessionLocal()
    try:
        yield db
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
