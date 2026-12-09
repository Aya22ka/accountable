"""Deals: the stage rules in spec 4.3, pipeline positions, and DEL-4.

Every change of stage, from the form, the deal page or the pipeline, goes through `_change_stage`.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import Connection, delete, func, insert, or_, select, update

from ..db import activities, contacts, deals, events, organizations
from ..errors import Invalid
from ..stages import CLOSED_STAGES, OPEN_STAGES, STAGES, USUAL_PROBABILITY, further
from . import contacts as contact_service
from . import timeline
from .common import clean_text, exists, expected_revenue, one

NOT_FOUND = "That deal no longer exists"
FIELDS = ("name", "organization_id", "contact_id", "stage", "value", "probability", "close_date")

# Positions: smaller is higher. New positions go halfway between neighbours; when two
# get closer than MIN_GAP, the column is renumbered STEP apart.
STEP = 1024.0
MIN_GAP = 1e-6

CLOSED_DAYS_ON_BOARD = 90  # PIPE-7


def _require(conn: Connection, deal_id: int) -> dict[str, Any]:
    return one(conn, deals, deal_id, NOT_FOUND)


def is_late(stage: str, close_date: date, today: date) -> bool:
    """DEAL-3: open, and the close date is before today."""
    return stage in OPEN_STAGES and close_date < today


def _clean(conn: Connection, data: dict[str, Any]) -> dict[str, Any]:
    values = {k: clean_text(v) for k, v in data.items() if k in FIELDS}
    if "name" in values and not values["name"]:
        raise Invalid("name", "Enter a name")
    if "stage" in values and values["stage"] not in STAGES:
        raise Invalid("stage", "Choose a stage")
    if "value" in values:
        if values["value"] is None:
            raise Invalid("value", "Enter a value in US dollars")
        if values["value"] < 0:
            raise Invalid("value", "Value can't be less than zero")
    if "probability" in values:
        if values["probability"] is None:
            values.pop("probability")
        elif not 0 <= values["probability"] <= 100:
            raise Invalid("probability", "Probability must be between 0 and 100")
    if "close_date" in values and values["close_date"] is None:
        raise Invalid("close_date", "Enter a close date")
    if values.get("organization_id") is not None and not exists(conn, organizations, values["organization_id"]):
        raise Invalid("organization_id", "That organization no longer exists")
    if values.get("contact_id") is not None and not exists(conn, contacts, values["contact_id"]):
        raise Invalid("contact_id", "That contact no longer exists")
    return values


def _decorate(row: Any, today: date, last: dict[int, datetime]) -> dict[str, Any]:
    return {
        **row,
        "expected_revenue": expected_revenue(row["value"], row["probability"]),
        "late": is_late(row["stage"], row["close_date"], today),
        "last_activity_at": last.get(row["id"]),
    }


def _named_select():
    return select(
        deals,
        organizations.c.name.label("organization_name"),
        contacts.c.name.label("contact_name"),
    ).select_from(
        deals.outerjoin(organizations, deals.c.organization_id == organizations.c.id).outerjoin(
            contacts, deals.c.contact_id == contacts.c.id
        )
    )


def list_deals(conn: Connection, today: date) -> list[dict[str, Any]]:
    last = timeline.deal_last_activity(conn)
    rows = conn.execute(_named_select().order_by(deals.c.name, deals.c.id)).mappings()
    return [_decorate(row, today, last) for row in rows]


def get_deal(conn: Connection, deal_id: int, today: date) -> dict[str, Any]:
    _require(conn, deal_id)
    last = timeline.deal_last_activity(conn)
    row = conn.execute(_named_select().where(deals.c.id == deal_id)).mappings().one()
    return {**_decorate(row, today, last), "open_follow_ups": timeline.deal_follow_ups(conn, deal_id, today)}


def pipeline(conn: Connection, today: date) -> dict[str, Any]:
    """Open deals, plus Won and Lost closed in the last 90 days, in board order (PIPE-7)."""
    closed_since = today - timedelta(days=CLOSED_DAYS_ON_BOARD)
    rows = conn.execute(
        _named_select()
        .where(or_(deals.c.stage.in_(OPEN_STAGES), deals.c.close_date >= closed_since))
        .order_by(deals.c.stage, deals.c.position, deals.c.id)
    ).mappings()
    order = {stage: i for i, stage in enumerate(STAGES)}
    items = sorted(
        (_decorate(row, today, {}) for row in rows),
        key=lambda d: (order[d["stage"]], d["position"], d["id"]),
    )
    for item in items:
        item.pop("last_activity_at", None)
    return {"deals": items, "closed_since": closed_since, "today": today}


# Positions


def _top_position(conn: Connection, stage: str, exclude: int | None = None) -> float:
    query = select(func.min(deals.c.position)).where(deals.c.stage == stage)
    if exclude is not None:
        query = query.where(deals.c.id != exclude)
    lowest = conn.execute(query).scalar_one()
    return 0.0 if lowest is None else lowest - STEP


def _column(conn: Connection, stage: str, exclude: int) -> list[tuple[int, float]]:
    return [
        (row.id, row.position)
        for row in conn.execute(
            select(deals.c.id, deals.c.position)
            .where(deals.c.stage == stage, deals.c.id != exclude)
            .order_by(deals.c.position, deals.c.id)
        )
    ]


def renumber(conn: Connection, stage: str, exclude: int | None = None) -> None:
    """Spreads a column's positions STEP apart, keeping their order."""
    for index, (deal_id, _) in enumerate(_column(conn, stage, exclude if exclude is not None else -1)):
        conn.execute(update(deals).where(deals.c.id == deal_id).values(position=index * STEP))


def _position_between(
    conn: Connection, stage: str, before_id: int | None, after_id: int | None, moving_id: int
) -> float:
    """Where a card lands between `before_id` (the card above) and `after_id` (the card below).

    Neighbours that no longer exist, or are no longer in the column, are ignored.
    """
    for attempt in range(2):
        column = _column(conn, stage, moving_id)
        index_of = {deal_id: i for i, (deal_id, _) in enumerate(column)}
        above = index_of.get(before_id) if before_id is not None else None
        below = index_of.get(after_id) if after_id is not None else None

        if above is None and below is None:
            return column[0][1] - STEP if column else 0.0
        if above is not None and below is None:
            below = above + 1 if above + 1 < len(column) else None
        elif below is not None and above is None:
            above = below - 1 if below - 1 >= 0 else None

        if above is None:
            return column[below][1] - STEP
        if below is None:
            return column[above][1] + STEP
        low, high = column[above][1], column[below][1]
        if high - low >= 2 * MIN_GAP:  # so both new gaps stay at least MIN_GAP
            return (low + high) / 2
        if attempt == 0:
            renumber(conn, stage, exclude=moving_id)
    # After renumbering the gap is STEP, so this is only reached if the neighbours are out of order.
    return column[above][1] + MIN_GAP


# Stage changes (spec 4.3)


def _change_stage(
    conn: Connection,
    deal: dict[str, Any],
    new_stage: str,
    today: date,
    now: datetime,
    *,
    probability: int | None = None,
    close_date: date | None = None,
    position: float | None = None,
) -> None:
    """All the rules for a change of stage, in the caller's transaction:
    1. probability to the stage's usual value, unless this save sets it by hand;
    2. a stage_change event;
    3. furthest_stage moves forward (Lost never counts);
    4. Won or Lost sets the close date to today, unless this save sets it by hand;
    5. Won makes the main contact a customer, with a became_customer event.
    """
    old_stage = deal["stage"]
    values: dict[str, Any] = {
        "stage": new_stage,
        "probability": probability if probability is not None else USUAL_PROBABILITY[new_stage],
        "furthest_stage": further(deal["furthest_stage"], new_stage),
        "position": position if position is not None else _top_position(conn, new_stage, exclude=deal["id"]),
    }
    if close_date is not None:
        values["close_date"] = close_date
    elif new_stage in CLOSED_STAGES:
        values["close_date"] = today
    conn.execute(update(deals).where(deals.c.id == deal["id"]).values(**values))
    conn.execute(
        insert(events).values(
            kind="stage_change",
            deal_id=deal["id"],
            from_stage=old_stage,
            to_stage=new_stage,
            deal_name=deal["name"],
            occurred_at=now,
        )
    )
    if new_stage == "won":
        _won(conn, deal["id"], deal["contact_id"], deal["name"], now)


def _won(conn: Connection, deal_id: int, contact_id: int | None, deal_name: str, now: datetime) -> None:
    if contact_id is None:
        return
    if contact_service.make_customer(conn, contact_id):
        conn.execute(
            insert(events).values(
                kind="became_customer",
                deal_id=deal_id,
                contact_id=contact_id,
                deal_name=deal_name,
                occurred_at=now,
            )
        )


def create_deal(conn: Connection, data: dict[str, Any], today: date, now: datetime) -> dict[str, Any]:
    values = _clean(conn, data)
    for field, message in (
        ("name", "Enter a name"),
        ("value", "Enter a value in US dollars"),
        ("close_date", "Enter a close date"),
    ):
        if values.get(field) is None:
            raise Invalid(field, message)
    stage = values.get("stage") or "new"
    values["stage"] = stage
    values.setdefault("probability", USUAL_PROBABILITY[stage])
    values["furthest_stage"] = further("new", stage)
    values["position"] = _top_position(conn, stage)  # PIPE-4: new deals go to the top
    deal_id = conn.execute(insert(deals).values(**values)).inserted_primary_key[0]
    if stage == "won":
        _won(conn, deal_id, values.get("contact_id"), values["name"], now)
    return get_deal(conn, deal_id, today)


def update_deal(
    conn: Connection, deal_id: int, data: dict[str, Any], today: date, now: datetime
) -> dict[str, Any]:
    """A PATCH. Fields present are set; a change of stage follows the stage rules (DEAL-6)."""
    current = _require(conn, deal_id)
    values = _clean(conn, data)
    new_stage = values.pop("stage", current["stage"])
    stage_changes = new_stage != current["stage"]
    probability = values.pop("probability", None) if stage_changes else values.get("probability")
    close_date = values.pop("close_date", None) if stage_changes else values.get("close_date")
    if values:
        conn.execute(update(deals).where(deals.c.id == deal_id).values(**values))
    if stage_changes:
        deal = _require(conn, deal_id)
        _change_stage(conn, deal, new_stage, today, now, probability=probability, close_date=close_date)
    return get_deal(conn, deal_id, today)


def move_deal(
    conn: Connection,
    deal_id: int,
    stage: str,
    before_id: int | None,
    after_id: int | None,
    today: date,
    now: datetime,
) -> dict[str, Any]:
    """A drop on the pipeline (PIPE-2). Within a column only the order changes."""
    if stage not in STAGES:
        raise Invalid("stage", "Choose a stage")
    deal = _require(conn, deal_id)
    position = _position_between(conn, stage, before_id, after_id, deal_id)
    if stage == deal["stage"]:
        conn.execute(update(deals).where(deals.c.id == deal_id).values(position=position))
    else:
        _change_stage(conn, deal, stage, today, now, position=position)
    return get_deal(conn, deal_id, today)


# Deleting (DEL-4)


def _count(conn: Connection, table, *conditions) -> int:
    return conn.execute(select(func.count()).select_from(table).where(*conditions)).scalar_one()


def delete_impact(conn: Connection, deal_id: int) -> dict[str, Any]:
    deal = _require(conn, deal_id)
    mine = activities.c.deal_id == deal_id
    return {
        "name": deal["name"],
        "stage_entries_deleted": _count(conn, events, events.c.deal_id == deal_id, events.c.kind == "stage_change"),
        "activities_deleted": _count(conn, activities, mine, activities.c.contact_id.is_(None)),
        "activities_kept": _count(conn, activities, mine, activities.c.contact_id.is_not(None)),
        "customer_entries_kept": _count(
            conn, events, events.c.deal_id == deal_id, events.c.kind == "became_customer"
        ),
    }


def _delete_row(conn: Connection, deal_id: int) -> None:
    conn.execute(delete(deals).where(deals.c.id == deal_id))


def delete_deal(conn: Connection, deal_id: int) -> dict[str, Any]:
    """DEL-4: stage changes and deal-only activities go; activities also on a contact stay on
    the contact; "Became a customer" entries stay, still naming the deal. One transaction (DEL-5)."""
    impact = delete_impact(conn, deal_id)
    conn.execute(delete(events).where(events.c.deal_id == deal_id, events.c.kind == "stage_change"))
    conn.execute(update(events).where(events.c.deal_id == deal_id).values(deal_id=None))
    conn.execute(delete(activities).where(activities.c.deal_id == deal_id, activities.c.contact_id.is_(None)))
    conn.execute(update(activities).where(activities.c.deal_id == deal_id).values(deal_id=None))
    _delete_row(conn, deal_id)
    return impact
