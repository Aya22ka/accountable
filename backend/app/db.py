"""Engine, metadata and the five tables in spec 4.2."""

from __future__ import annotations

from pathlib import Path

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    Engine,
    Float,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    create_engine,
    event,
)

from .clock import utc_now
from .stages import STAGES

metadata = MetaData()

_stage_list = ", ".join(f"'{s}'" for s in STAGES)


def _timestamps() -> list[Column]:
    return [
        Column("created_at", DateTime, nullable=False, default=utc_now),
        Column("updated_at", DateTime, nullable=False, default=utc_now, onupdate=utc_now),
    ]


organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False),
    Column("website", String),
    Column("industry", String),
    Column("notes", Text),
    *_timestamps(),
    CheckConstraint("length(trim(name)) > 0", name="organization_name_required"),
)

contacts = Table(
    "contacts",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False),
    Column("email", String),
    Column("phone", String),
    Column("job_title", String),
    Column("organization_id", Integer, ForeignKey("organizations.id", ondelete="SET NULL"), index=True),
    Column("status", String, nullable=False, default="lead"),
    *_timestamps(),
    CheckConstraint("length(trim(name)) > 0", name="contact_name_required"),
    CheckConstraint("status IN ('lead', 'qualified', 'customer')", name="contact_status_valid"),
)

deals = Table(
    "deals",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False),
    Column("organization_id", Integer, ForeignKey("organizations.id", ondelete="SET NULL"), index=True),
    Column("contact_id", Integer, ForeignKey("contacts.id", ondelete="SET NULL"), index=True),
    Column("stage", String, nullable=False, default="new"),
    Column("value", Integer, nullable=False),
    Column("probability", Integer, nullable=False),
    Column("close_date", Date, nullable=False),
    Column("position", Float, nullable=False, default=0.0),
    Column("furthest_stage", String, nullable=False, default="new"),
    *_timestamps(),
    CheckConstraint("length(trim(name)) > 0", name="deal_name_required"),
    CheckConstraint(f"stage IN ({_stage_list})", name="deal_stage_valid"),
    CheckConstraint(f"furthest_stage IN ({_stage_list})", name="deal_furthest_stage_valid"),
    CheckConstraint("value >= 0", name="deal_value_not_negative"),
    CheckConstraint("probability BETWEEN 0 AND 100", name="deal_probability_range"),
    Index("ix_deals_stage_position", "stage", "position"),
    Index("ix_deals_close_date", "close_date"),
)

activities = Table(
    "activities",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("type", String, nullable=False),
    # SET NULL is only a safety net: the service layer decides what happens on delete (DEL-3, DEL-4),
    # and the check below stops a delete from leaving an activity with no link at all.
    Column("contact_id", Integer, ForeignKey("contacts.id", ondelete="SET NULL"), index=True),
    Column("deal_id", Integer, ForeignKey("deals.id", ondelete="SET NULL"), index=True),
    Column("description", Text, nullable=False),
    Column("occurred_at", DateTime, nullable=False, index=True),
    Column("follow_up_date", Date),
    Column("done", Boolean, nullable=False, default=False),
    *_timestamps(),
    CheckConstraint("type IN ('note', 'call', 'email')", name="activity_type_valid"),
    CheckConstraint("contact_id IS NOT NULL OR deal_id IS NOT NULL", name="activity_has_link"),
    CheckConstraint("length(trim(description)) > 0", name="activity_description_required"),
    Index("ix_activities_follow_up", "follow_up_date", "done"),
)

events = Table(
    "events",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("kind", String, nullable=False),
    Column("deal_id", Integer, ForeignKey("deals.id", ondelete="SET NULL"), index=True),
    Column("contact_id", Integer, ForeignKey("contacts.id", ondelete="CASCADE"), index=True),
    Column("from_stage", String),
    Column("to_stage", String),
    Column("deal_name", String),
    Column("occurred_at", DateTime, nullable=False, index=True),
    *_timestamps(),
    CheckConstraint("kind IN ('stage_change', 'became_customer')", name="event_kind_valid"),
)


def _on_connect(dbapi_connection, _record) -> None:
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys = ON")
    cursor.execute("PRAGMA journal_mode = WAL")
    cursor.execute("PRAGMA busy_timeout = 5000")
    cursor.close()


def make_engine(path: Path) -> Engine:
    """An engine for the SQLite file at `path`, with foreign keys, WAL mode and a busy timeout."""
    path.parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(f"sqlite:///{path.as_posix()}")
    event.listen(engine, "connect", _on_connect)
    return engine


def create_tables(engine: Engine) -> None:
    metadata.create_all(engine)
