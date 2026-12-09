from datetime import date

import pytest
from sqlalchemy import func, select

from app.db import activities, contacts, deals, events, organizations
from app.errors import NotFound
from app.services import contacts as contact_service
from app.services import deals as deal_service
from app.services import organizations as org_service
from app.services import timeline

from .conftest import NOW, TODAY


def count(conn, table, *where):
    return conn.execute(select(func.count()).select_from(table).where(*where)).scalar_one()


@pytest.fixture
def world(make, conn):
    """An organization with two contacts and two deals, activities on each, one deal won."""
    org = make.org("Acme Corp")
    ada = make.contact("Ada", organization_id=org["id"])
    bob = make.contact("Bob", organization_id=org["id"])
    renewal = make.deal("Acme renewal", organization_id=org["id"], contact_id=ada["id"])
    pilot = make.deal("Acme pilot", organization_id=org["id"])  # no main contact
    make.activity("Ada only", contact_id=ada["id"])
    make.activity("Ada only 2", contact_id=ada["id"])
    make.activity("Ada and renewal", deal_id=renewal["id"])  # linked to both (ACT-2)
    make.activity("Pilot only", deal_id=pilot["id"])
    make.activity("Bob only", contact_id=bob["id"])
    deal_service.update_deal(conn, renewal["id"], {"stage": "proposal"}, TODAY, NOW)
    deal_service.update_deal(conn, renewal["id"], {"stage": "won"}, TODAY, NOW)
    deal_service.update_deal(conn, pilot["id"], {"stage": "qualified"}, TODAY, NOW)
    conn.commit()
    return {"org": org, "ada": ada, "bob": bob, "renewal": renewal, "pilot": pilot}


def test_deleting_an_organization_keeps_its_contacts_and_deals(world, conn):
    impact = org_service.delete_organization(conn, world["org"]["id"])
    conn.commit()
    assert impact == {"name": "Acme Corp", "contacts_kept": 2, "deals_kept": 2}
    assert count(conn, organizations) == 0
    assert count(conn, contacts) == 2 and count(conn, contacts, contacts.c.organization_id.is_not(None)) == 0
    assert count(conn, deals) == 2 and count(conn, deals, deals.c.organization_id.is_not(None)) == 0
    assert count(conn, activities) == 5


def test_deleting_a_contact(world, conn):
    ada, renewal = world["ada"], world["renewal"]
    impact = contact_service.delete_contact(conn, ada["id"])
    conn.commit()
    assert impact == {
        "name": "Ada",
        "deals_kept": 1,
        "activities_deleted": 2,
        "activities_kept": 1,
        "customer_entries_deleted": 1,
    }
    # Their deal is kept, without a main contact.
    assert conn.execute(select(deals.c.contact_id).where(deals.c.id == renewal["id"])).scalar_one() is None
    # Contact-only activities are gone; the one also on the deal stays on the deal.
    texts = conn.execute(select(activities.c.description).order_by(activities.c.id)).scalars().all()
    assert texts == ["Ada and renewal", "Pilot only", "Bob only"]
    assert "Ada and renewal" in [e["text"] for e in timeline.deal_timeline(conn, renewal["id"])["entries"]]
    # Their "Became a customer" entry is gone; stage changes stay.
    assert count(conn, events, events.c.kind == "became_customer") == 0
    assert count(conn, events, events.c.kind == "stage_change") == 3


def test_deleting_a_deal(world, conn):
    ada, renewal = world["ada"], world["renewal"]
    impact = deal_service.delete_deal(conn, renewal["id"])
    conn.commit()
    assert impact == {
        "name": "Acme renewal",
        "stage_entries_deleted": 2,
        "activities_deleted": 0,
        "activities_kept": 1,
        "customer_entries_kept": 1,
    }
    assert count(conn, events, events.c.kind == "stage_change") == 1  # the pilot's
    # The activity also on Ada stays on Ada.
    ada_texts = [e["text"] for e in timeline.contact_timeline(conn, ada["id"])["entries"]]
    assert "Ada and renewal" in ada_texts
    # "Became a customer" stays and still names the deal.
    assert "Became a customer (won Acme renewal)" in ada_texts


def test_deleting_a_deal_without_a_contact_deletes_its_activities(world, conn):
    impact = deal_service.delete_deal(conn, world["pilot"]["id"])
    conn.commit()
    assert impact["activities_deleted"] == 1 and impact["activities_kept"] == 0
    assert impact["stage_entries_deleted"] == 1
    assert count(conn, activities, activities.c.description == "Pilot only") == 0


def test_delete_impact_counts_match_what_each_delete_does(world, conn):
    ada, pilot, org = world["ada"], world["pilot"], world["org"]

    before = count(conn, activities)
    impact = contact_service.delete_impact(conn, ada["id"])
    contact_service.delete_contact(conn, ada["id"])
    assert before - count(conn, activities) == impact["activities_deleted"]
    conn.rollback()

    before_events = count(conn, events, events.c.kind == "stage_change")
    impact = deal_service.delete_impact(conn, pilot["id"])
    deal_service.delete_deal(conn, pilot["id"])
    assert before_events - count(conn, events, events.c.kind == "stage_change") == impact["stage_entries_deleted"]
    conn.rollback()

    impact = org_service.delete_impact(conn, org["id"])
    assert impact["contacts_kept"] == count(conn, contacts, contacts.c.organization_id == org["id"])
    assert impact["deals_kept"] == count(conn, deals, deals.c.organization_id == org["id"])


@pytest.mark.parametrize("kind", ["contact", "deal"])
def test_a_delete_that_fails_partway_changes_nothing(world, engine, monkeypatch, kind):
    service = contact_service if kind == "contact" else deal_service
    target = world["ada"] if kind == "contact" else world["renewal"]

    def fail(_conn, _id):
        raise RuntimeError("disk full")

    monkeypatch.setattr(service, "_delete_row", fail)
    with engine.connect() as fresh:
        before = {t.name: count(fresh, t) for t in (contacts, deals, activities, events)}
    with pytest.raises(RuntimeError):
        with engine.begin() as conn:  # one transaction, as the API runs it (DEL-5)
            if kind == "contact":
                contact_service.delete_contact(conn, target["id"])
            else:
                deal_service.delete_deal(conn, target["id"])
    with engine.connect() as fresh:
        after = {t.name: count(fresh, t) for t in (contacts, deals, activities, events)}
        assert after == before
        assert fresh.execute(select(deals.c.contact_id).where(deals.c.id == world["renewal"]["id"])).scalar_one()


def test_deleting_something_missing_says_so(conn):
    with pytest.raises(NotFound, match="That deal no longer exists"):
        deal_service.delete_deal(conn, 42)
    with pytest.raises(NotFound, match="That contact no longer exists"):
        contact_service.delete_contact(conn, 42)
    with pytest.raises(NotFound, match="That organization no longer exists"):
        org_service.delete_organization(conn, 42)


def test_unused_dates_are_fine(make):
    assert make.deal(close_date=date(2027, 1, 1))["close_date"] == date(2027, 1, 1)
