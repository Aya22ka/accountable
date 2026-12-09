"""Contacts (CON-1 to CON-3, DEL-3)."""

from __future__ import annotations

from datetime import date
from typing import Any

from sqlalchemy import Connection, and_, delete, func, insert, select, update

from ..db import activities, contacts, deals, events, organizations
from ..errors import Invalid
from ..stages import OPEN_STAGES
from . import timeline
from .common import clean_text, exists, expected_revenue, one

NOT_FOUND = "That contact no longer exists"
FIELDS = ("name", "email", "phone", "job_title", "organization_id", "status")
STATUSES = ("lead", "qualified", "customer")


def _require(conn: Connection, contact_id: int) -> dict[str, Any]:
    return one(conn, contacts, contact_id, NOT_FOUND)


def _clean(conn: Connection, data: dict[str, Any]) -> dict[str, Any]:
    values = {k: clean_text(v) for k, v in data.items() if k in FIELDS}
    if "name" in values and not values["name"]:
        raise Invalid("name", "Enter a name")
    if "status" in values and values["status"] not in STATUSES:
        raise Invalid("status", "Choose Lead, Qualified or Customer")
    if values.get("organization_id") is not None and not exists(conn, organizations, values["organization_id"]):
        raise Invalid("organization_id", "That organization no longer exists")
    return values


def _with_names(conn: Connection, query) -> list[dict[str, Any]]:
    last = timeline.contact_last_activity(conn)
    rows = conn.execute(
        query.add_columns(organizations.c.name.label("organization_name")).select_from(
            contacts.outerjoin(organizations, contacts.c.organization_id == organizations.c.id)
        )
    ).mappings()
    return [{**row, "last_activity_at": last.get(row["id"])} for row in rows]


def list_contacts(conn: Connection, status: str | None = None) -> list[dict[str, Any]]:
    query = select(contacts).order_by(contacts.c.name, contacts.c.id)
    if status:
        if status not in STATUSES:
            raise Invalid("status", "Choose Lead, Qualified or Customer")
        query = query.where(contacts.c.status == status)
    return _with_names(conn, query)


def get_contact(conn: Connection, contact_id: int, today: date) -> dict[str, Any]:
    _require(conn, contact_id)
    contact = _with_names(conn, select(contacts).where(contacts.c.id == contact_id))[0]
    deal_last = timeline.deal_last_activity(conn)
    their_deals = [
        {
            **row,
            "expected_revenue": expected_revenue(row["value"], row["probability"]),
            "late": row["stage"] in OPEN_STAGES and row["close_date"] < today,
            "last_activity_at": deal_last.get(row["id"]),
        }
        for row in conn.execute(
            select(deals, organizations.c.name.label("organization_name"))
            .select_from(deals.outerjoin(organizations, deals.c.organization_id == organizations.c.id))
            .where(deals.c.contact_id == contact_id)
            .order_by(deals.c.close_date, deals.c.id)
        ).mappings()
    ]
    return {
        **contact,
        "deals": their_deals,
        "open_follow_ups": timeline.contact_follow_ups(conn, contact_id, today),
    }


def create_contact(conn: Connection, data: dict[str, Any]) -> dict[str, Any]:
    values = _clean(conn, data)
    if not values.get("name"):
        raise Invalid("name", "Enter a name")
    values.setdefault("status", "lead")
    if values["status"] is None:
        values["status"] = "lead"
    contact_id = conn.execute(insert(contacts).values(**values)).inserted_primary_key[0]
    return _require(conn, contact_id)


def update_contact(conn: Connection, contact_id: int, data: dict[str, Any]) -> dict[str, Any]:
    _require(conn, contact_id)
    values = _clean(conn, data)
    if "status" in values and values["status"] is None:
        raise Invalid("status", "Choose Lead, Qualified or Customer")
    if values:
        conn.execute(update(contacts).where(contacts.c.id == contact_id).values(**values))
    return _require(conn, contact_id)


def _count(conn: Connection, table, *conditions) -> int:
    return conn.execute(select(func.count()).select_from(table).where(*conditions)).scalar_one()


def delete_impact(conn: Connection, contact_id: int) -> dict[str, Any]:
    contact = _require(conn, contact_id)
    mine = activities.c.contact_id == contact_id
    return {
        "name": contact["name"],
        "deals_kept": _count(conn, deals, deals.c.contact_id == contact_id),
        "activities_deleted": _count(conn, activities, mine, activities.c.deal_id.is_(None)),
        "activities_kept": _count(conn, activities, mine, activities.c.deal_id.is_not(None)),
        "customer_entries_deleted": _count(
            conn, events, events.c.contact_id == contact_id, events.c.kind == "became_customer"
        ),
    }


def _delete_row(conn: Connection, contact_id: int) -> None:
    conn.execute(delete(contacts).where(contacts.c.id == contact_id))


def delete_contact(conn: Connection, contact_id: int) -> dict[str, Any]:
    """DEL-3: deals are kept without a main contact; contact-only activities and
    "Became a customer" entries are deleted; activities also on a deal stay on the deal.
    The caller runs this in one transaction (DEL-5)."""
    impact = delete_impact(conn, contact_id)
    conn.execute(delete(activities).where(activities.c.contact_id == contact_id, activities.c.deal_id.is_(None)))
    conn.execute(update(activities).where(activities.c.contact_id == contact_id).values(contact_id=None))
    conn.execute(delete(events).where(and_(events.c.contact_id == contact_id)))
    conn.execute(update(deals).where(deals.c.contact_id == contact_id).values(contact_id=None))
    _delete_row(conn, contact_id)
    return impact


def make_customer(conn: Connection, contact_id: int) -> bool:
    """Makes the contact a customer. Returns False if they already were one."""
    contact = _require(conn, contact_id)
    if contact["status"] == "customer":
        return False
    conn.execute(update(contacts).where(contacts.c.id == contact_id).values(status="customer"))
    return True
