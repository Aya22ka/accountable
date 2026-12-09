from collections import Counter, defaultdict
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app import seed
from app.db import activities, contacts, deals, events, make_engine, organizations
from app.main import create_app
from app.stages import FUNNEL_STAGES, OPEN_STAGES, USUAL_PROBABILITY

from .conftest import NOW, TODAY


@pytest.fixture
def sample(engine):
    seed.load(engine, "sample", TODAY, NOW)
    return engine


def rows(engine, table):
    with engine.connect() as conn:
        return [dict(r) for r in conn.execute(select(table).order_by(table.c.id)).mappings()]


def count(engine, table):
    with engine.connect() as conn:
        return conn.execute(select(func.count()).select_from(table)).scalar_one()


def test_sample_counts(sample):
    assert count(sample, organizations) == 15
    assert 40 <= count(sample, contacts) <= 50
    assert 55 <= count(sample, deals) <= 65
    assert 130 <= count(sample, activities) <= 170


def test_sample_has_every_status_and_industry_spread(sample):
    statuses = Counter(c["status"] for c in rows(sample, contacts))
    assert 17 <= statuses["lead"] <= 23 and 8 <= statuses["qualified"] <= 12 and 13 <= statuses["customer"] <= 17
    assert len({o["industry"] for o in rows(sample, organizations)}) >= 5
    assert 1 <= sum(1 for c in rows(sample, contacts) if c["organization_id"] is None) <= 8


def test_sample_has_every_stage_late_deals_and_values_in_range(sample):
    all_deals = rows(sample, deals)
    assert {d["stage"] for d in all_deals} == {"new", "qualified", "proposal", "negotiation", "won", "lost"}
    late = [d for d in all_deals if d["stage"] in OPEN_STAGES and d["close_date"] < TODAY]
    assert 4 <= len(late) <= 5
    assert all(2_000 <= d["value"] <= 250_000 for d in all_deals)
    future = [d for d in all_deals if d["stage"] in OPEN_STAGES and d["close_date"] >= TODAY]
    assert all(d["close_date"] <= TODAY + timedelta(days=93) for d in future)


def test_sample_has_won_and_lost_deals_in_each_of_the_past_12_months(sample):
    all_deals = rows(sample, deals)
    for back in range(12):
        index = TODAY.year * 12 + TODAY.month - 1 - back
        year, month = index // 12, index % 12 + 1
        in_month = [d for d in all_deals if (d["close_date"].year, d["close_date"].month) == (year, month)]
        assert any(d["stage"] == "won" for d in in_month), (year, month)
        assert any(d["stage"] == "lost" for d in in_month), (year, month)
    closed = [d for d in all_deals if d["stage"] in ("won", "lost")]
    assert all(d["close_date"] <= TODAY for d in closed)


def test_sample_follow_ups(sample):
    follow_ups = [a for a in rows(sample, activities) if a["follow_up_date"] is not None]
    overdue = [a for a in follow_ups if not a["done"] and a["follow_up_date"] < TODAY]
    coming_up = [a for a in follow_ups if not a["done"] and TODAY <= a["follow_up_date"] <= TODAY + timedelta(days=7)]
    done = [a for a in follow_ups if a["done"]]
    assert len(overdue) == 5
    assert len(coming_up) == 8
    assert len(done) >= 3


def test_sample_obeys_the_rules(sample):
    all_deals = rows(sample, deals)
    all_events = rows(sample, events)
    all_contacts = {c["id"]: c for c in rows(sample, contacts)}

    # Probabilities match stages, except a few hand-set ones on open deals.
    hand_set = [d for d in all_deals if d["probability"] != USUAL_PROBABILITY[d["stage"]]]
    assert len(hand_set) <= 3
    assert all(d["stage"] in OPEN_STAGES for d in hand_set)

    # furthest_stage and the stage match each deal's history.
    history = defaultdict(list)
    for e in sorted(all_events, key=lambda e: (e["occurred_at"], e["id"])):
        if e["kind"] == "stage_change":
            history[e["deal_id"]].append(e)
    for d in all_deals:
        path = ["new"] + [e["to_stage"] for e in history[d["id"]]]
        assert path[-1] == d["stage"], d["name"]
        for before, after in zip(history[d["id"]], history[d["id"]][1:]):
            assert before["to_stage"] == after["from_stage"]
        reached = max((FUNNEL_STAGES.index(s) for s in path if s in FUNNEL_STAGES), default=0)
        assert d["furthest_stage"] == FUNNEL_STAGES[reached], d["name"]
        assert all(e["occurred_at"] >= d["created_at"] for e in history[d["id"]])

    # Contacts with won deals are customers, each with one "Became a customer" entry.
    won_contacts = {d["contact_id"] for d in all_deals if d["stage"] == "won" and d["contact_id"]}
    assert won_contacts
    assert all(all_contacts[c]["status"] == "customer" for c in won_contacts)
    customer_events = Counter(e["contact_id"] for e in all_events if e["kind"] == "became_customer")
    assert set(customer_events) == won_contacts
    assert all(n == 1 for n in customer_events.values())

    # Every activity has a contact or a deal, and its contact is the deal's main contact when both are set.
    deal_contact = {d["id"]: d["contact_id"] for d in all_deals}
    for a in rows(sample, activities):
        assert a["contact_id"] is not None or a["deal_id"] is not None
        if a["deal_id"] is not None and a["contact_id"] is not None:
            assert deal_contact[a["deal_id"]] == a["contact_id"]

    # Nothing happens in the future.
    assert all(e["occurred_at"] <= NOW for e in all_events)
    assert all(a["occurred_at"] <= NOW for a in rows(sample, activities))


def test_seeding_twice_gives_the_same_data(tmp_path):
    first, second = make_engine(tmp_path / "a.db"), make_engine(tmp_path / "b.db")
    seed.load(first, "sample", TODAY, NOW)
    seed.load(second, "sample", TODAY, NOW)
    for table in (organizations, contacts, deals, activities, events):
        assert rows(first, table) == rows(second, table)
    # Another day: the same records, with dates moved.
    later = make_engine(tmp_path / "c.db")
    seed.load(later, "sample", TODAY + timedelta(days=1), NOW + timedelta(days=1))
    strip = lambda d: (d["name"], d["stage"], d["value"], d["contact_id"], d["organization_id"])  # noqa: E731
    assert [strip(d) for d in rows(first, deals)] == [strip(d) for d in rows(later, deals)]
    first.dispose(), second.dispose(), later.dispose()


def test_seeding_replaces_all_data(sample):
    seed.load(sample, "sample", TODAY, NOW)
    assert count(sample, organizations) == 15


def test_empty_leaves_an_empty_database_and_the_app_doesnt_refill_it(db_file, monkeypatch, capsys):
    assert seed.main([]) == 0
    assert seed.main(["--empty", "--yes"]) == 0
    with TestClient(create_app()):
        pass
    engine = make_engine(db_file)
    for table in (organizations, contacts, deals, activities, events):
        assert count(engine, table) == 0
    engine.dispose()


def test_empty_asks_first_and_does_nothing_without_yes(db_file, monkeypatch):
    seed.main([])
    monkeypatch.setattr("builtins.input", lambda _prompt: "no")
    assert seed.main(["--empty"]) == 1
    engine = make_engine(db_file)
    assert count(engine, organizations) == 15
    engine.dispose()
    monkeypatch.setattr("builtins.input", lambda _prompt: "yes")
    assert seed.main(["--empty"]) == 0


def test_a_missing_database_file_is_created_and_filled(db_file):
    assert not db_file.exists()
    with TestClient(create_app()):
        pass
    assert db_file.exists()
    engine = make_engine(db_file)
    assert count(engine, organizations) == 15
    assert count(engine, deals) >= 55
    engine.dispose()


def test_large_creates_at_least_3000_of_each(engine):
    seed.load(engine, "large", TODAY, NOW)
    for table in (organizations, contacts, deals, activities):
        assert count(engine, table) >= 3000
