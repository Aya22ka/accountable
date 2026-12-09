"""Timelines, last activity dates and open follow-ups (ORG-3, CON-3, DEAL-4, ACT-6 to ACT-8).

A timeline merges activities and automatic entries (events), newest first:
- deal: activities with its deal_id, and its stage changes;
- contact: activities with their contact_id, and their "Became a customer" entries;
- organization: the union of its current contacts' and deals' timelines, without duplicates.
"""

from __future__ import annotations

from datetime import date, datetime
from typing import Any

from sqlalchemy import ColumnElement, Connection, and_, false, func, or_, select

from ..db import activities, contacts, deals, events
from ..stages import LABELS

PAGE_SIZE = 25

_activity_contact = contacts.alias("activity_contact")
_activity_deal = deals.alias("activity_deal")
_event_contact = contacts.alias("event_contact")
_event_deal = deals.alias("event_deal")


def _activities_select():
    return select(
        activities,
        _activity_contact.c.name.label("contact_name"),
        _activity_deal.c.name.label("deal_name"),
    ).select_from(
        activities.outerjoin(_activity_contact, activities.c.contact_id == _activity_contact.c.id).outerjoin(
            _activity_deal, activities.c.deal_id == _activity_deal.c.id
        )
    )


def _events_select():
    return select(
        events,
        _event_contact.c.name.label("contact_name"),
        _event_deal.c.name.label("current_deal_name"),
    ).select_from(
        events.outerjoin(_event_contact, events.c.contact_id == _event_contact.c.id).outerjoin(
            _event_deal, events.c.deal_id == _event_deal.c.id
        )
    )


def activity_entry(row: Any) -> dict[str, Any]:
    return {
        "key": f"activity-{row['id']}",
        "source": "activity",
        "id": row["id"],
        "kind": row["type"],
        "text": row["description"],
        "occurred_at": row["occurred_at"],
        "follow_up_date": row["follow_up_date"],
        "done": bool(row["done"]),
        "contact_id": row["contact_id"],
        "contact_name": row["contact_name"],
        "deal_id": row["deal_id"],
        "deal_name": row["deal_name"],
        "from_stage": None,
        "to_stage": None,
        "editable": True,
        "created_at": row["created_at"],
    }


def event_text(kind: str, from_stage: str | None, to_stage: str | None, deal_name: str | None) -> str:
    if kind == "stage_change":
        return f"Moved from {LABELS.get(from_stage or '', from_stage)} to {LABELS.get(to_stage or '', to_stage)}"
    return f"Became a customer (won {deal_name})"


def event_entry(row: Any) -> dict[str, Any]:
    # "Became a customer (won …)" keeps the name the deal had when it was won (spec 4.2).
    # Links use the deal's current name when it still exists.
    stored_name = row["deal_name"]
    current_name = row["current_deal_name"]
    return {
        "key": f"event-{row['id']}",
        "source": "event",
        "id": row["id"],
        "kind": row["kind"],
        "text": event_text(row["kind"], row["from_stage"], row["to_stage"], stored_name),
        "occurred_at": row["occurred_at"],
        "follow_up_date": None,
        "done": None,
        "contact_id": row["contact_id"],
        "contact_name": row["contact_name"],
        "deal_id": row["deal_id"],
        "deal_name": current_name if current_name is not None else stored_name,
        "from_stage": row["from_stage"],
        "to_stage": row["to_stage"],
        "editable": False,
        "created_at": row["created_at"],
    }


def _merged(
    conn: Connection,
    activity_where: ColumnElement[bool],
    event_where: ColumnElement[bool],
    offset: int,
    limit: int,
) -> dict[str, Any]:
    wanted = offset + limit
    activity_rows = conn.execute(
        _activities_select()
        .where(activity_where)
        .order_by(activities.c.occurred_at.desc(), activities.c.created_at.desc(), activities.c.id.desc())
        .limit(wanted)
    ).mappings()
    event_rows = conn.execute(
        _events_select()
        .where(event_where)
        .order_by(events.c.occurred_at.desc(), events.c.created_at.desc(), events.c.id.desc())
        .limit(wanted)
    ).mappings()
    entries = [activity_entry(r) for r in activity_rows] + [event_entry(r) for r in event_rows]
    # Newest first; at the same moment, the entry made last comes first.
    entries.sort(key=lambda e: (e["occurred_at"], e["created_at"], e["source"] == "event", e["id"]), reverse=True)
    for entry in entries:
        entry.pop("created_at")
    total = conn.execute(select(func.count()).select_from(activities).where(activity_where)).scalar_one()
    total += conn.execute(select(func.count()).select_from(events).where(event_where)).scalar_one()
    page = entries[offset:wanted]
    return {"entries": page, "total": total, "offset": offset, "has_more": offset + len(page) < total}


def _deal_activity_where(deal_id: int):
    return activities.c.deal_id == deal_id


def _deal_event_where(deal_id: int):
    return and_(events.c.kind == "stage_change", events.c.deal_id == deal_id)


def _contact_activity_where(contact_id: int):
    return activities.c.contact_id == contact_id


def _contact_event_where(contact_id: int):
    return and_(events.c.kind == "became_customer", events.c.contact_id == contact_id)


def _organization_wheres(org_id: int):
    contact_ids = select(contacts.c.id).where(contacts.c.organization_id == org_id).scalar_subquery()
    deal_ids = select(deals.c.id).where(deals.c.organization_id == org_id).scalar_subquery()
    activity_where = or_(activities.c.contact_id.in_(contact_ids), activities.c.deal_id.in_(deal_ids))
    event_where = or_(
        and_(events.c.kind == "stage_change", events.c.deal_id.in_(deal_ids)),
        and_(events.c.kind == "became_customer", events.c.contact_id.in_(contact_ids)),
    )
    return activity_where, event_where


def deal_timeline(conn: Connection, deal_id: int, offset: int = 0, limit: int = PAGE_SIZE) -> dict[str, Any]:
    return _merged(conn, _deal_activity_where(deal_id), _deal_event_where(deal_id), offset, limit)


def contact_timeline(conn: Connection, contact_id: int, offset: int = 0, limit: int = PAGE_SIZE) -> dict[str, Any]:
    return _merged(conn, _contact_activity_where(contact_id), _contact_event_where(contact_id), offset, limit)


def organization_timeline(conn: Connection, org_id: int, offset: int = 0, limit: int = PAGE_SIZE) -> dict[str, Any]:
    activity_where, event_where = _organization_wheres(org_id)
    return _merged(conn, activity_where, event_where, offset, limit)


def recent_entries(conn: Connection, limit: int = 10) -> list[dict[str, Any]]:
    """The latest activities and automatic entries across everything (DASH-8)."""
    everything = activities.c.id.is_not(None)
    return _merged(conn, everything, events.c.id.is_not(None), 0, limit)["entries"]


# Last activity (ACT-8)


def _max_by(conn: Connection, key_column, time_column, where=None) -> dict[int, datetime]:
    query = select(key_column, func.max(time_column)).where(key_column.is_not(None)).group_by(key_column)
    if where is not None:
        query = query.where(where)
    return {key: when for key, when in conn.execute(query)}


def _latest(*values: datetime | None) -> datetime | None:
    present = [v for v in values if v is not None]
    return max(present) if present else None


def contact_last_activity(conn: Connection) -> dict[int, datetime]:
    from_activities = _max_by(conn, activities.c.contact_id, activities.c.occurred_at)
    from_events = _max_by(conn, events.c.contact_id, events.c.occurred_at, events.c.kind == "became_customer")
    return {k: _latest(from_activities.get(k), from_events.get(k)) for k in from_activities.keys() | from_events.keys()}


def deal_last_activity(conn: Connection) -> dict[int, datetime]:
    from_activities = _max_by(conn, activities.c.deal_id, activities.c.occurred_at)
    from_events = _max_by(conn, events.c.deal_id, events.c.occurred_at, events.c.kind == "stage_change")
    return {k: _latest(from_activities.get(k), from_events.get(k)) for k in from_activities.keys() | from_events.keys()}


def organization_last_activity(conn: Connection) -> dict[int, datetime]:
    contact_last = contact_last_activity(conn)
    deal_last = deal_last_activity(conn)
    result: dict[int, datetime] = {}

    def offer(org_id: int | None, when: datetime | None) -> None:
        if org_id is None or when is None:
            return
        if org_id not in result or when > result[org_id]:
            result[org_id] = when

    for contact_id, org_id in conn.execute(select(contacts.c.id, contacts.c.organization_id)):
        offer(org_id, contact_last.get(contact_id))
    for deal_id, org_id in conn.execute(select(deals.c.id, deals.c.organization_id)):
        offer(org_id, deal_last.get(deal_id))
    return result


# Open follow-ups (ACT-7)


def _follow_ups(conn: Connection, where: ColumnElement[bool], today: date) -> list[dict[str, Any]]:
    rows = conn.execute(
        _activities_select()
        .where(where, activities.c.follow_up_date.is_not(None), activities.c.done == false())
        .order_by(activities.c.follow_up_date, activities.c.occurred_at, activities.c.id)
    ).mappings()
    items = []
    for row in rows:
        entry = activity_entry(row)
        entry["overdue"] = row["follow_up_date"] < today
        items.append(entry)
    return items


def deal_follow_ups(conn: Connection, deal_id: int, today: date) -> list[dict[str, Any]]:
    return _follow_ups(conn, _deal_activity_where(deal_id), today)


def contact_follow_ups(conn: Connection, contact_id: int, today: date) -> list[dict[str, Any]]:
    return _follow_ups(conn, _contact_activity_where(contact_id), today)


def organization_follow_ups(conn: Connection, org_id: int, today: date) -> list[dict[str, Any]]:
    activity_where, _ = _organization_wheres(org_id)
    return _follow_ups(conn, activity_where, today)


def follow_ups_between(conn: Connection, today: date, last_day: date) -> list[dict[str, Any]]:
    """Every open follow-up due on or before `last_day`, soonest first (dashboard)."""
    return _follow_ups(conn, activities.c.follow_up_date <= last_day, today)
