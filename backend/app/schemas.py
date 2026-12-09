"""Pydantic models for every request and reply (spec 4.2 and 4.4)."""

from __future__ import annotations

from datetime import UTC, date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, PlainSerializer

Stage = Literal["new", "qualified", "proposal", "negotiation", "won", "lost"]
Status = Literal["lead", "qualified", "customer"]
ActivityType = Literal["note", "call", "email"]
EntryKind = Literal["note", "call", "email", "stage_change", "became_customer"]


def _utc_text(value: datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    return value.astimezone(UTC).isoformat().replace("+00:00", "Z")


# Timestamps are stored in UTC without a zone, and sent with a "Z" so the browser shows local time.
UtcDateTime = Annotated[datetime, PlainSerializer(_utc_text, return_type=str)]

Name = Annotated[str, Field(min_length=1, max_length=200)]
ShortText = Annotated[str, Field(max_length=500)]
LongText = Annotated[str, Field(max_length=10_000)]
Money = Annotated[int, Field(ge=0, le=1_000_000_000_000)]
Percent = Annotated[int, Field(ge=0, le=100)]


class Input(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="ignore")


# Requests


class OrganizationCreate(Input):
    name: Name
    website: ShortText | None = None
    industry: ShortText | None = None
    notes: LongText | None = None


class OrganizationUpdate(Input):
    name: Name | None = None
    website: ShortText | None = None
    industry: ShortText | None = None
    notes: LongText | None = None


class ContactCreate(Input):
    name: Name
    email: ShortText | None = None
    phone: ShortText | None = None
    job_title: ShortText | None = None
    organization_id: int | None = None
    status: Status = "lead"


class ContactUpdate(Input):
    name: Name | None = None
    email: ShortText | None = None
    phone: ShortText | None = None
    job_title: ShortText | None = None
    organization_id: int | None = None
    status: Status | None = None


class DealCreate(Input):
    name: Name
    organization_id: int | None = None
    contact_id: int | None = None
    stage: Stage = "new"
    value: Money
    probability: Percent | None = None
    close_date: date


class DealUpdate(Input):
    name: Name | None = None
    organization_id: int | None = None
    contact_id: int | None = None
    stage: Stage | None = None
    value: Money | None = None
    probability: Percent | None = None
    close_date: date | None = None


class DealMove(Input):
    stage: Stage
    before_id: int | None = None
    after_id: int | None = None


class ActivityCreate(Input):
    type: ActivityType = "note"
    description: Annotated[str, Field(min_length=1, max_length=10_000)]
    occurred_at: datetime | None = None
    follow_up_date: date | None = None
    done: bool = False
    contact_id: int | None = None
    deal_id: int | None = None


class ActivityUpdate(Input):
    type: ActivityType | None = None
    description: Annotated[str, Field(min_length=1, max_length=10_000)] | None = None
    occurred_at: datetime | None = None
    follow_up_date: date | None = None
    done: bool | None = None


# Replies


class Reply(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Organization(Reply):
    id: int
    name: str
    website: str | None
    industry: str | None
    notes: str | None
    created_at: UtcDateTime
    updated_at: UtcDateTime


class OrganizationRow(Organization):
    contact_count: int
    open_deal_count: int
    open_pipeline: int
    last_activity_at: UtcDateTime | None


class Contact(Reply):
    id: int
    name: str
    email: str | None
    phone: str | None
    job_title: str | None
    organization_id: int | None
    status: Status
    created_at: UtcDateTime
    updated_at: UtcDateTime


class ContactRow(Contact):
    organization_name: str | None = None
    last_activity_at: UtcDateTime | None = None


class Deal(Reply):
    id: int
    name: str
    organization_id: int | None
    organization_name: str | None = None
    contact_id: int | None
    contact_name: str | None = None
    stage: Stage
    value: int
    probability: int
    expected_revenue: int
    close_date: date
    position: float
    furthest_stage: Stage
    late: bool
    last_activity_at: UtcDateTime | None = None
    created_at: UtcDateTime
    updated_at: UtcDateTime


class TimelineEntry(Reply):
    key: str
    source: Literal["activity", "event"]
    id: int
    kind: EntryKind
    text: str
    occurred_at: UtcDateTime
    follow_up_date: date | None
    done: bool | None
    contact_id: int | None
    contact_name: str | None
    deal_id: int | None
    deal_name: str | None
    from_stage: Stage | None
    to_stage: Stage | None
    editable: bool


class FollowUp(TimelineEntry):
    overdue: bool


class TimelinePage(Reply):
    entries: list[TimelineEntry]
    total: int
    offset: int
    has_more: bool


class OrganizationDetail(OrganizationRow):
    contacts: list[ContactRow]
    deals: list[Deal]
    open_follow_ups: list[FollowUp]


class ContactDetail(ContactRow):
    deals: list[Deal]
    open_follow_ups: list[FollowUp]


class DealDetail(Deal):
    open_follow_ups: list[FollowUp]


class Pipeline(Reply):
    deals: list[Deal]
    closed_since: date
    today: date


class OrganizationDeleteImpact(Reply):
    name: str
    contacts_kept: int
    deals_kept: int


class ContactDeleteImpact(Reply):
    name: str
    deals_kept: int
    activities_deleted: int
    activities_kept: int
    customer_entries_deleted: int


class DealDeleteImpact(Reply):
    name: str
    stage_entries_deleted: int
    activities_deleted: int
    activities_kept: int
    customer_entries_kept: int


class MonthFigures(Reply):
    month: str
    revenue_won: int
    deals_won: int
    deals_lost: int


class OpenPipeline(Reply):
    value: int
    expected_revenue: int
    count: int
    late: int


class StageFigures(Reply):
    stage: Stage
    value: int
    count: int
    expected_revenue: int


class FunnelStep(Reply):
    stage: Stage
    value: int
    count: int


class DashboardFollowUps(Reply):
    overdue: list[FollowUp]
    coming_up: list[FollowUp]


class Dashboard(Reply):
    range: Literal["3m", "6m", "12m", "ytd"]
    today: date
    start: date
    end: date
    months: list[MonthFigures]
    revenue_won: int
    deals_won: int
    deals_lost: int
    open_pipeline: OpenPipeline
    by_stage: list[StageFigures]
    funnel: list[FunnelStep]
    follow_ups: DashboardFollowUps
    recent: list[TimelineEntry]
