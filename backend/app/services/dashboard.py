"""Every dashboard figure for a range, in one call (spec 4.3, DASH-1 to DASH-9).

The figures are grouped in Python over plain queries, not with SQLite date functions,
so the queries stay portable to Postgres.
"""

from __future__ import annotations

import calendar
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import Connection, select

from ..db import deals
from ..errors import Invalid
from ..stages import CLOSED_STAGES, FUNNEL_STAGES, OPEN_STAGES, funnel_rank
from . import timeline
from .common import expected_revenue

RANGES = {"3m": 3, "6m": 6, "12m": 12, "ytd": None}
COMING_UP_DAYS = 7  # Decision 8


def _add_months(first_of_month: date, count: int) -> date:
    month_index = first_of_month.year * 12 + (first_of_month.month - 1) + count
    return date(month_index // 12, month_index % 12 + 1, 1)


def range_months(range_key: str, today: date) -> list[date]:
    """The first day of each month in the range, oldest first. The current month is always last."""
    if range_key not in RANGES:
        raise Invalid("range", "Choose 3 months, 6 months, 12 months or year to date")
    current = today.replace(day=1)
    count = RANGES[range_key]
    if count is None:
        count = today.month
    return [_add_months(current, -i) for i in range(count - 1, -1, -1)]


def _month_end(first_of_month: date) -> date:
    return first_of_month.replace(day=calendar.monthrange(first_of_month.year, first_of_month.month)[1])


def dashboard(conn: Connection, range_key: str, today: date) -> dict[str, Any]:
    months = range_months(range_key, today)
    start, end = months[0], _month_end(months[-1])

    # Won and lost per month, by close date (DASH-3, DASH-4)
    per_month = {(m.year, m.month): {"revenue_won": 0, "deals_won": 0, "deals_lost": 0} for m in months}
    for stage, value, close_date in conn.execute(
        select(deals.c.stage, deals.c.value, deals.c.close_date).where(
            deals.c.stage.in_(CLOSED_STAGES), deals.c.close_date >= start, deals.c.close_date <= end
        )
    ):
        bucket = per_month[(close_date.year, close_date.month)]
        if stage == "won":
            bucket["revenue_won"] += value
            bucket["deals_won"] += 1
        else:
            bucket["deals_lost"] += 1
    month_rows = [{"month": m.isoformat()[:7], **per_month[(m.year, m.month)]} for m in months]
    revenue_won = sum(m["revenue_won"] for m in month_rows)
    deals_won = sum(m["deals_won"] for m in month_rows)
    deals_lost = sum(m["deals_lost"] for m in month_rows)

    # Open pipeline, for today whatever the range (DASH-2, DASH-6)
    by_stage = {s: {"stage": s, "value": 0, "count": 0, "expected_revenue": 0} for s in OPEN_STAGES}
    late = 0
    for stage, value, probability, close_date in conn.execute(
        select(deals.c.stage, deals.c.value, deals.c.probability, deals.c.close_date).where(
            deals.c.stage.in_(OPEN_STAGES)
        )
    ):
        row = by_stage[stage]
        row["value"] += value
        row["count"] += 1
        row["expected_revenue"] += expected_revenue(value, probability)
        if close_date < today:
            late += 1
    stages = list(by_stage.values())
    open_pipeline = {
        "value": sum(s["value"] for s in stages),
        "expected_revenue": sum(s["expected_revenue"] for s in stages),
        "count": sum(s["count"] for s in stages),
        "late": late,
    }

    # Funnel: deals created in the range, by how far they got (Decision 7, DASH-5)
    created_since = datetime(start.year, start.month, start.day)
    funnel = {s: {"stage": s, "value": 0, "count": 0} for s in FUNNEL_STAGES}
    for value, furthest in conn.execute(
        select(deals.c.value, deals.c.furthest_stage).where(deals.c.created_at >= created_since)
    ):
        reached = funnel_rank(furthest)
        for stage in FUNNEL_STAGES:
            if funnel_rank(stage) <= reached:
                funnel[stage]["value"] += value
                funnel[stage]["count"] += 1

    # Follow-ups: overdue, then coming up from today to 7 days ahead (DASH-7)
    items = timeline.follow_ups_between(conn, today, today + timedelta(days=COMING_UP_DAYS))
    overdue = [i for i in items if i["overdue"]]
    coming_up = [i for i in items if not i["overdue"]]

    return {
        "range": range_key,
        "today": today,
        "start": start,
        "end": end,
        "months": month_rows,
        "revenue_won": revenue_won,
        "deals_won": deals_won,
        "deals_lost": deals_lost,
        "open_pipeline": open_pipeline,
        "by_stage": stages,
        "funnel": list(funnel.values()),
        "follow_ups": {"overdue": overdue, "coming_up": coming_up},
        "recent": timeline.recent_entries(conn, 10),
    }
