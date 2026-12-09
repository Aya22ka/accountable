from datetime import date

import pytest
from sqlalchemy import select

from app.db import contacts, events
from app.errors import Invalid
from app.services import contacts as contact_service
from app.services import deals as deal_service
from app.services.common import expected_revenue

from .conftest import NOW, TODAY


def update(conn, deal, **changes):
    result = deal_service.update_deal(conn, deal["id"], changes, TODAY, NOW)
    conn.commit()
    return result


def stage_events(conn, deal_id):
    return conn.execute(
        select(events.c.from_stage, events.c.to_stage)
        .where(events.c.deal_id == deal_id, events.c.kind == "stage_change")
        .order_by(events.c.id)
    ).all()


def customer_events(conn, contact_id):
    return conn.execute(
        select(events.c.deal_name).where(events.c.contact_id == contact_id, events.c.kind == "became_customer")
    ).scalars().all()


# Probability


@pytest.mark.parametrize(
    "stage, probability",
    [("new", 10), ("qualified", 25), ("proposal", 50), ("negotiation", 75), ("won", 100), ("lost", 0)],
)
def test_new_deal_takes_its_stages_usual_probability(make, stage, probability):
    assert make.deal(stage=stage)["probability"] == probability


def test_probability_entered_on_creation_is_kept(make):
    assert make.deal(stage="qualified", probability=40)["probability"] == 40


def test_changing_stage_sets_the_usual_probability(make, conn):
    deal = make.deal(stage="new", probability=33)
    assert update(conn, deal, stage="proposal")["probability"] == 50


def test_stage_and_probability_in_the_same_save_keeps_the_hand_set_value(make, conn):
    deal = make.deal()
    assert update(conn, deal, stage="negotiation", probability=60)["probability"] == 60


def test_hand_set_probability_stays_until_the_next_stage_change(make, conn):
    deal = make.deal(stage="qualified")
    update(conn, deal, probability=40)
    assert update(conn, deal, name="Renamed", value=20_000)["probability"] == 40
    assert update(conn, deal, close_date=date(2027, 2, 1))["probability"] == 40
    assert update(conn, deal, stage="proposal")["probability"] == 50


# Stage events


def test_each_stage_change_records_one_event(make, conn):
    deal = make.deal()
    update(conn, deal, stage="qualified")
    update(conn, deal, stage="proposal")
    deal_service.move_deal(conn, deal["id"], "negotiation", None, None, TODAY, NOW)
    assert stage_events(conn, deal["id"]) == [
        ("new", "qualified"),
        ("qualified", "proposal"),
        ("proposal", "negotiation"),
    ]


def test_a_save_that_keeps_the_stage_records_no_event(make, conn):
    deal = make.deal(stage="proposal")
    update(conn, deal, name="Bigger", value=99_000, stage="proposal")
    assert stage_events(conn, deal["id"]) == []


# furthest_stage


def test_furthest_stage_moves_forward_and_never_back(make, conn):
    deal = make.deal()
    assert deal["furthest_stage"] == "new"
    assert update(conn, deal, stage="proposal")["furthest_stage"] == "proposal"
    assert update(conn, deal, stage="qualified")["furthest_stage"] == "proposal"
    assert update(conn, deal, stage="negotiation")["furthest_stage"] == "negotiation"


def test_lost_never_counts_for_furthest_stage(make, conn):
    deal = make.deal(stage="qualified")
    assert update(conn, deal, stage="lost")["furthest_stage"] == "qualified"
    assert make.deal("Lost from the start", stage="lost")["furthest_stage"] == "new"


def test_won_counts_and_stays_after_moving_out(make, conn):
    deal = make.deal(stage="negotiation")
    assert update(conn, deal, stage="won")["furthest_stage"] == "won"
    assert update(conn, deal, stage="proposal")["furthest_stage"] == "won"


# Close date


@pytest.mark.parametrize("closed", ["won", "lost"])
def test_moving_to_won_or_lost_sets_the_close_date_to_today(make, conn, closed):
    deal = make.deal(close_date=date(2027, 3, 1))
    assert update(conn, deal, stage=closed)["close_date"] == TODAY


def test_moving_on_the_pipeline_to_won_sets_the_close_date_too(make, conn):
    deal = make.deal(close_date=date(2027, 3, 1))
    moved = deal_service.move_deal(conn, deal["id"], "won", None, None, TODAY, NOW)
    assert moved["close_date"] == TODAY


def test_close_date_edited_after_winning_is_kept(make, conn):
    deal = make.deal()
    update(conn, deal, stage="won")
    assert update(conn, deal, close_date=date(2026, 12, 1))["close_date"] == date(2026, 12, 1)
    assert update(conn, deal, name="Renamed")["close_date"] == date(2026, 12, 1)


def test_moving_to_an_open_stage_keeps_the_close_date(make, conn):
    deal = make.deal(close_date=date(2027, 3, 1))
    assert update(conn, deal, stage="proposal")["close_date"] == date(2027, 3, 1)


# Won makes the main contact a customer


def test_won_makes_the_main_contact_a_customer_with_an_entry(make, conn):
    contact = make.contact(status="qualified")
    deal = make.deal("Acme renewal", contact_id=contact["id"])
    update(conn, deal, stage="won")
    assert contact_service.get_contact(conn, contact["id"], TODAY)["status"] == "customer"
    assert customer_events(conn, contact["id"]) == ["Acme renewal"]


def test_won_does_nothing_to_a_contact_who_is_already_a_customer(make, conn):
    contact = make.contact(status="customer")
    deal = make.deal(contact_id=contact["id"])
    update(conn, deal, stage="won")
    assert customer_events(conn, contact["id"]) == []


def test_won_without_a_main_contact_does_nothing_else(make, conn):
    deal = make.deal()
    update(conn, deal, stage="won")
    assert conn.execute(select(events.c.kind).where(events.c.kind == "became_customer")).all() == []


def test_moving_out_of_won_leaves_the_contact_a_customer(make, conn):
    contact = make.contact()
    deal = make.deal(contact_id=contact["id"])
    update(conn, deal, stage="won")
    update(conn, deal, stage="negotiation")
    assert conn.execute(select(contacts.c.status).where(contacts.c.id == contact["id"])).scalar_one() == "customer"
    assert len(customer_events(conn, contact["id"])) == 1


def test_a_deal_created_as_won_makes_its_contact_a_customer(make, conn):
    contact = make.contact()
    make.deal("Signed already", contact_id=contact["id"], stage="won")
    assert customer_events(conn, contact["id"]) == ["Signed already"]


# Late


@pytest.mark.parametrize(
    "stage, close_date, late",
    [
        ("new", date(2026, 12, 8), True),
        ("negotiation", date(2026, 11, 1), True),
        ("proposal", TODAY, False),
        ("qualified", date(2026, 12, 10), False),
        ("won", date(2026, 12, 1), False),
        ("lost", date(2026, 12, 1), False),
    ],
)
def test_late_is_open_with_a_close_date_before_today(stage, close_date, late):
    assert deal_service.is_late(stage, close_date, TODAY) is late


def test_late_flag_on_listed_deals(make, conn):
    make.deal("Late one", close_date=date(2026, 12, 1))
    make.deal("On time", close_date=date(2026, 12, 9))
    flags = {d["name"]: d["late"] for d in deal_service.list_deals(conn, TODAY)}
    assert flags == {"Late one": True, "On time": False}


# Expected revenue


@pytest.mark.parametrize(
    "value, probability, expected",
    [(48_000, 75, 36_000), (12_345, 10, 1_235), (12_345, 50, 6_173), (999, 33, 330), (0, 50, 0), (7, 0, 0)],
)
def test_expected_revenue_is_value_times_probability_rounded(value, probability, expected):
    assert expected_revenue(value, probability) == expected


def test_deal_reports_expected_revenue(make):
    assert make.deal(value=48_000, stage="negotiation")["expected_revenue"] == 36_000


# Validation


@pytest.mark.parametrize(
    "fields, field",
    [
        ({"name": "  "}, "name"),
        ({"value": -1}, "value"),
        ({"probability": 101}, "probability"),
        ({"probability": -5}, "probability"),
        ({"close_date": None}, "close_date"),
        ({"stage": "maybe"}, "stage"),
        ({"organization_id": 999}, "organization_id"),
        ({"contact_id": 999}, "contact_id"),
    ],
)
def test_validation(conn, fields, field):
    data = {"name": "Deal", "value": 100, "close_date": date(2027, 1, 1), **fields}
    with pytest.raises(Invalid) as error:
        deal_service.create_deal(conn, data, TODAY, NOW)
    assert error.value.field == field


def test_value_and_close_date_are_required(conn):
    with pytest.raises(Invalid) as error:
        deal_service.create_deal(conn, {"name": "Deal", "close_date": date(2027, 1, 1)}, TODAY, NOW)
    assert error.value.field == "value"
    with pytest.raises(Invalid) as error:
        deal_service.create_deal(conn, {"name": "Deal", "value": 5}, TODAY, NOW)
    assert error.value.field == "close_date"
