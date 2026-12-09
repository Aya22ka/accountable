"""Activities and follow-ups (ACT-1 to ACT-5)."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import Connection, delete, insert, select, update

from ..clock import to_utc_naive
from ..db import activities, contacts, deals
from ..errors import Invalid
from .common import clean_text, exists, one
from .timeline import _activities_select, activity_entry

NOT_FOUND = "That activity no longer exists"
TYPES = ("note", "call", "email")
EDITABLE = ("type", "description", "occurred_at", "follow_up_date", "done")


def get_activity(conn: Connection, activity_id: int) -> dict[str, Any]:
    one(conn, activities, activity_id, NOT_FOUND)
    row = conn.execute(_activities_select().where(activities.c.id == activity_id)).mappings().one()
    return activity_entry(row)


def _clean(data: dict[str, Any]) -> dict[str, Any]:
    values = {k: clean_text(v) for k, v in data.items() if k in EDITABLE}
    if "type" in values and values["type"] not in TYPES:
        raise Invalid("type", "Choose Note, Call or Email")
    if "description" in values and not values["description"]:
        raise Invalid("description", "Enter a description")
    if "occurred_at" in values:
        if values["occurred_at"] is None:
            raise Invalid("occurred_at", "Enter when it happened")
        values["occurred_at"] = to_utc_naive(values["occurred_at"])
    if "done" in values and values["done"] is None:
        values["done"] = False
    return values


def create_activity(conn: Connection, data: dict[str, Any], now: datetime) -> dict[str, Any]:
    values = _clean(data)
    if not values.get("description"):
        raise Invalid("description", "Enter a description")
    values.setdefault("type", "note")
    values.setdefault("occurred_at", now)
    contact_id = data.get("contact_id")
    deal_id = data.get("deal_id")
    if contact_id is None and deal_id is None:
        raise Invalid("contact_id", "Link the activity to a contact or a deal")
    if contact_id is not None and not exists(conn, contacts, contact_id):
        raise Invalid("contact_id", "That contact no longer exists")
    if deal_id is not None:
        deal = conn.execute(select(deals.c.id, deals.c.contact_id).where(deals.c.id == deal_id)).first()
        if deal is None:
            raise Invalid("deal_id", "That deal no longer exists")
        if contact_id is None:
            contact_id = deal.contact_id  # ACT-2: also on the deal's main contact
        elif deal.contact_id != contact_id:
            raise Invalid("deal_id", "Choose one of this contact's deals")  # ACT-3
    if not values.get("follow_up_date"):
        values["done"] = False
    activity_id = conn.execute(
        insert(activities).values(**values, contact_id=contact_id, deal_id=deal_id)
    ).inserted_primary_key[0]
    return get_activity(conn, activity_id)


def update_activity(conn: Connection, activity_id: int, data: dict[str, Any]) -> dict[str, Any]:
    current = one(conn, activities, activity_id, NOT_FOUND)
    values = _clean(data)
    follow_up = values.get("follow_up_date", current["follow_up_date"])
    if follow_up is None:
        values["done"] = False  # Done only exists with a follow-up date (ACT-1)
    if values:
        conn.execute(update(activities).where(activities.c.id == activity_id).values(**values))
    return get_activity(conn, activity_id)


def delete_activity(conn: Connection, activity_id: int) -> None:
    one(conn, activities, activity_id, NOT_FOUND)
    conn.execute(delete(activities).where(activities.c.id == activity_id))
