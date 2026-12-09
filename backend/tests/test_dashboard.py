from datetime import date, datetime

import pytest
from sqlalchemy import insert

from app.db import deals
from app.services import dashboard as dashboard_service
from app.stages import USUAL_PROBABILITY

from .conftest import TODAY


def add_deal(conn, name, stage, value, close_date, probability=None, furthest=None, created=None):
    conn.execute(
        insert(deals).values(
            name=name,
            stage=stage,
            value=value,
            probability=USUAL_PROBABILITY[stage] if probability is None else probability,
            close_date=close_date,
            position=0,
            furthest_stage=furthest or ("new" if stage == "lost" else stage),
            created_at=created or datetime(2026, 6, 1),
        )
    )


@pytest.fixture
def closed_deals(conn):
    for name, value, closed in [
        ("W Dec", 10_000, date(2026, 12, 3)),
        ("W Nov a", 20_000, date(2026, 11, 15)),
        ("W Nov b", 5_000, date(2026, 11, 1)),
        ("W Jul", 7_000, date(2026, 7, 10)),
        ("W Jan", 3_000, date(2026, 1, 20)),
        ("W last Dec", 99_000, date(2025, 12, 31)),
        ("W next Jan", 4_000, date(2027, 1, 1)),
    ]:
        add_deal(conn, name, "won", value, closed)
    for name, closed in [
        ("L Dec", date(2026, 12, 1)),
        ("L Oct", date(2026, 10, 5)),
        ("L Jun", date(2026, 6, 6)),
        ("L last Dec", date(2025, 12, 15)),
    ]:
        add_deal(conn, name, "lost", 50_000, closed)
    conn.commit()


def series(result, field):
    return [m[field] for m in result["months"]]


def test_range_months():
    assert dashboard_service.range_months("3m", TODAY) == [date(2026, 10, 1), date(2026, 11, 1), date(2026, 12, 1)]
    assert len(dashboard_service.range_months("6m", TODAY)) == 6
    assert dashboard_service.range_months("12m", TODAY)[0] == date(2026, 1, 1)
    assert dashboard_service.range_months("ytd", TODAY)[0] == date(2026, 1, 1)
    assert dashboard_service.range_months("ytd", date(2027, 1, 2)) == [date(2027, 1, 1)]
    assert dashboard_service.range_months("12m", date(2027, 1, 2))[0] == date(2026, 2, 1)


@pytest.mark.parametrize(
    "range_key, months, revenue, won, lost",
    [
        ("3m", ["2026-10", "2026-11", "2026-12"], [0, 25_000, 10_000], [0, 2, 1], [1, 0, 1]),
        (
            "6m",
            ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"],
            [7_000, 0, 0, 0, 25_000, 10_000],
            [1, 0, 0, 0, 2, 1],
            [0, 0, 0, 1, 0, 1],
        ),
        (
            "12m",
            [f"2026-{m:02}" for m in range(1, 13)],
            [3_000, 0, 0, 0, 0, 0, 7_000, 0, 0, 0, 25_000, 10_000],
            [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 2, 1],
            [0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1],
        ),
        (
            "ytd",
            [f"2026-{m:02}" for m in range(1, 13)],
            [3_000, 0, 0, 0, 0, 0, 7_000, 0, 0, 0, 25_000, 10_000],
            [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 2, 1],
            [0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1],
        ),
    ],
)
def test_won_and_lost_per_month_for_each_range(conn, closed_deals, range_key, months, revenue, won, lost):
    result = dashboard_service.dashboard(conn, range_key, TODAY)
    assert series(result, "month") == months
    assert series(result, "revenue_won") == revenue
    assert series(result, "deals_won") == won
    assert series(result, "deals_lost") == lost
    assert result["revenue_won"] == sum(revenue)
    assert result["deals_won"] == sum(won)
    assert result["deals_lost"] == sum(lost)


def test_year_to_date_on_2_january_covers_only_january(conn, closed_deals):
    result = dashboard_service.dashboard(conn, "ytd", date(2027, 1, 2))
    assert series(result, "month") == ["2027-01"]
    assert series(result, "revenue_won") == [4_000]
    assert result["deals_won"] == 1 and result["deals_lost"] == 0


def test_open_pipeline_counts_only_open_deals_whatever_the_range(conn, closed_deals):
    add_deal(conn, "Open new", "new", 10_000, date(2026, 12, 1))  # late
    add_deal(conn, "Open proposal", "proposal", 40_000, date(2027, 1, 10), probability=60)
    add_deal(conn, "Open negotiation", "negotiation", 20_000, date(2027, 2, 1))
    conn.commit()
    for range_key in ("3m", "6m", "12m", "ytd"):
        result = dashboard_service.dashboard(conn, range_key, TODAY)
        assert result["open_pipeline"] == {"value": 70_000, "expected_revenue": 40_000, "count": 3, "late": 1}
        assert result["by_stage"] == [
            {"stage": "new", "value": 10_000, "count": 1, "expected_revenue": 1_000},
            {"stage": "qualified", "value": 0, "count": 0, "expected_revenue": 0},
            {"stage": "proposal", "value": 40_000, "count": 1, "expected_revenue": 24_000},
            {"stage": "negotiation", "value": 20_000, "count": 1, "expected_revenue": 15_000},
        ]


def test_funnel_counts_deals_created_in_the_range_by_furthest_stage(conn):
    add_deal(conn, "A", "new", 1_000, date(2027, 1, 1), created=datetime(2026, 11, 2))
    add_deal(conn, "B lost at proposal", "lost", 2_000, date(2026, 12, 1), furthest="proposal",
             created=datetime(2026, 10, 2))
    add_deal(conn, "C won", "won", 4_000, date(2026, 12, 1), created=datetime(2026, 7, 1))
    add_deal(conn, "D", "negotiation", 8_000, date(2027, 1, 1), created=datetime(2026, 3, 1))
    add_deal(conn, "E old", "won", 16_000, date(2026, 2, 1), created=datetime(2025, 6, 1))
    conn.commit()
    funnel = {f["stage"]: f["value"] for f in dashboard_service.dashboard(conn, "12m", TODAY)["funnel"]}
    assert funnel == {"new": 15_000, "qualified": 14_000, "proposal": 14_000, "negotiation": 12_000, "won": 4_000}
    funnel = {f["stage"]: f["value"] for f in dashboard_service.dashboard(conn, "3m", TODAY)["funnel"]}
    assert funnel == {"new": 3_000, "qualified": 2_000, "proposal": 2_000, "negotiation": 0, "won": 0}


def test_follow_ups_overdue_and_coming_up(make, conn):
    contact = make.contact()
    for text, due, done in [
        ("Overdue", date(2026, 12, 1), False),
        ("Overdue but done", date(2026, 12, 2), True),
        ("Today", TODAY, False),
        ("In a week", date(2026, 12, 16), False),
        ("Too far", date(2026, 12, 17), False),
        ("Yesterday", date(2026, 12, 8), False),
    ]:
        make.activity(text, contact_id=contact["id"], follow_up_date=due, done=done)
    follow_ups = dashboard_service.dashboard(conn, "12m", TODAY)["follow_ups"]
    assert [f["text"] for f in follow_ups["overdue"]] == ["Overdue", "Yesterday"]
    assert [f["text"] for f in follow_ups["coming_up"]] == ["Today", "In a week"]


def test_recent_activity_is_the_latest_ten(make, conn):
    contact = make.contact()
    for i in range(12):
        make.activity(f"Note {i}", contact_id=contact["id"], occurred_at=datetime(2026, 12, 1, 9, i))
    recent = dashboard_service.dashboard(conn, "12m", TODAY)["recent"]
    assert [r["text"] for r in recent] == [f"Note {i}" for i in range(11, 1, -1)]


def test_an_unknown_range_is_refused(conn):
    from app.errors import Invalid

    with pytest.raises(Invalid):
        dashboard_service.dashboard(conn, "2y", TODAY)
