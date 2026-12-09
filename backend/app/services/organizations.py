"""Organizations (ORG-1 to ORG-3, DEL-2)."""

from __future__ import annotations

from collections import defaultdict
from datetime import date
from typing import Any

from sqlalchemy import Connection, delete, func, insert, select, update

from ..db import contacts, deals, organizations
from ..errors import Invalid
from ..stages import OPEN_STAGES
from . import timeline
from .common import clean_text, expected_revenue, one

NOT_FOUND = "That organization no longer exists"
FIELDS = ("name", "website", "industry", "notes")


def _require(conn: Connection, org_id: int) -> dict[str, Any]:
    return one(conn, organizations, org_id, NOT_FOUND)


def _clean(data: dict[str, Any]) -> dict[str, Any]:
    values = {k: clean_text(v) for k, v in data.items() if k in FIELDS}
    if "name" in values and not values["name"]:
        raise Invalid("name", "Enter a name")
    return values


def list_organizations(conn: Connection) -> list[dict[str, Any]]:
    contact_counts = dict(
        conn.execute(
            select(contacts.c.organization_id, func.count())
            .where(contacts.c.organization_id.is_not(None))
            .group_by(contacts.c.organization_id)
        ).all()
    )
    open_counts: dict[int, int] = defaultdict(int)
    open_values: dict[int, int] = defaultdict(int)
    for org_id, count, total in conn.execute(
        select(deals.c.organization_id, func.count(), func.coalesce(func.sum(deals.c.value), 0))
        .where(deals.c.organization_id.is_not(None), deals.c.stage.in_(OPEN_STAGES))
        .group_by(deals.c.organization_id)
    ):
        open_counts[org_id] = count
        open_values[org_id] = total
    last = timeline.organization_last_activity(conn)
    rows = conn.execute(select(organizations).order_by(organizations.c.name, organizations.c.id)).mappings()
    return [
        {
            **row,
            "contact_count": contact_counts.get(row["id"], 0),
            "open_deal_count": open_counts.get(row["id"], 0),
            "open_pipeline": open_values.get(row["id"], 0),
            "last_activity_at": last.get(row["id"]),
        }
        for row in rows
    ]


def get_organization(conn: Connection, org_id: int, today: date) -> dict[str, Any]:
    org = _require(conn, org_id)
    contact_last = timeline.contact_last_activity(conn)
    deal_last = timeline.deal_last_activity(conn)
    org_contacts = [
        {**row, "last_activity_at": contact_last.get(row["id"])}
        for row in conn.execute(
            select(contacts).where(contacts.c.organization_id == org_id).order_by(contacts.c.name, contacts.c.id)
        ).mappings()
    ]
    contact_names = {c["id"]: c["name"] for c in conn.execute(select(contacts.c.id, contacts.c.name)).mappings()}
    org_deals = []
    for row in conn.execute(
        select(deals).where(deals.c.organization_id == org_id).order_by(deals.c.close_date, deals.c.id)
    ).mappings():
        org_deals.append(
            {
                **row,
                "contact_name": contact_names.get(row["contact_id"]),
                "expected_revenue": expected_revenue(row["value"], row["probability"]),
                "late": row["stage"] in OPEN_STAGES and row["close_date"] < today,
                "last_activity_at": deal_last.get(row["id"]),
            }
        )
    open_deals = [d for d in org_deals if d["stage"] in OPEN_STAGES]
    return {
        **org,
        "contact_count": len(org_contacts),
        "open_deal_count": len(open_deals),
        "open_pipeline": sum(d["value"] for d in open_deals),
        "contacts": org_contacts,
        "deals": org_deals,
        "open_follow_ups": timeline.organization_follow_ups(conn, org_id, today),
        "last_activity_at": timeline.organization_last_activity(conn).get(org_id),
    }


def create_organization(conn: Connection, data: dict[str, Any]) -> dict[str, Any]:
    values = _clean(data)
    if not values.get("name"):
        raise Invalid("name", "Enter a name")
    org_id = conn.execute(insert(organizations).values(**values)).inserted_primary_key[0]
    return _require(conn, org_id)


def update_organization(conn: Connection, org_id: int, data: dict[str, Any]) -> dict[str, Any]:
    _require(conn, org_id)
    values = _clean(data)
    if values:
        conn.execute(update(organizations).where(organizations.c.id == org_id).values(**values))
    return _require(conn, org_id)


def delete_impact(conn: Connection, org_id: int) -> dict[str, Any]:
    org = _require(conn, org_id)
    contact_count = conn.execute(
        select(func.count()).select_from(contacts).where(contacts.c.organization_id == org_id)
    ).scalar_one()
    deal_count = conn.execute(
        select(func.count()).select_from(deals).where(deals.c.organization_id == org_id)
    ).scalar_one()
    return {"name": org["name"], "contacts_kept": contact_count, "deals_kept": deal_count}


def delete_organization(conn: Connection, org_id: int) -> dict[str, Any]:
    """DEL-2: its contacts and deals are kept, and no longer belong to an organization."""
    impact = delete_impact(conn, org_id)
    conn.execute(update(contacts).where(contacts.c.organization_id == org_id).values(organization_id=None))
    conn.execute(update(deals).where(deals.c.organization_id == org_id).values(organization_id=None))
    conn.execute(delete(organizations).where(organizations.c.id == org_id))
    return impact


def industries(conn: Connection) -> list[str]:
    """Industries already in use, for the form's suggestions."""
    rows = conn.execute(
        select(organizations.c.industry).where(organizations.c.industry.is_not(None)).distinct()
    ).scalars()
    return sorted(rows, key=str.lower)
