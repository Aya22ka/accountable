from datetime import datetime, timedelta

from app.services import deals as deal_service
from app.services import timeline

from .conftest import NOW, TODAY

T0 = datetime(2026, 11, 1, 9, 0)


def at(minutes):
    return T0 + timedelta(minutes=minutes)


def texts(page):
    return [e["text"] for e in page["entries"]]


def test_a_deal_timeline_holds_its_activities_and_stage_changes_newest_first(make, conn):
    contact = make.contact()
    deal = make.deal(contact_id=contact["id"])
    make.activity("First call", deal_id=deal["id"], occurred_at=at(0), type="call")
    deal_service.update_deal(conn, deal["id"], {"stage": "qualified"}, TODAY, at(10))
    make.activity("Sent pricing", deal_id=deal["id"], occurred_at=at(20), type="email")
    deal_service.update_deal(conn, deal["id"], {"stage": "won"}, TODAY, at(30))
    make.activity("Only on the contact", contact_id=contact["id"], occurred_at=at(40))
    page = timeline.deal_timeline(conn, deal["id"])
    assert texts(page) == ["Moved from Qualified to Won", "Sent pricing", "Moved from New to Qualified", "First call"]
    kinds = [e["kind"] for e in page["entries"]]
    assert kinds == ["stage_change", "email", "stage_change", "call"]
    assert [e["editable"] for e in page["entries"]] == [False, True, False, True]


def test_a_contact_timeline_holds_their_activities_deal_activities_and_customer_entries(make, conn):
    contact = make.contact()
    deal = make.deal("Big win", contact_id=contact["id"])
    make.activity("On the contact", contact_id=contact["id"], occurred_at=at(0))
    make.activity("On their deal", deal_id=deal["id"], occurred_at=at(10))
    deal_service.update_deal(conn, deal["id"], {"stage": "won"}, TODAY, at(20))
    page = timeline.contact_timeline(conn, contact["id"])
    assert texts(page) == ["Became a customer (won Big win)", "On their deal", "On the contact"]


def test_timelines_come_25_at_a_time(make, conn):
    contact = make.contact()
    for i in range(30):
        make.activity(f"Note {i:02}", contact_id=contact["id"], occurred_at=at(i))
    first = timeline.contact_timeline(conn, contact["id"])
    assert len(first["entries"]) == 25
    assert first["total"] == 30 and first["has_more"] is True
    assert texts(first)[0] == "Note 29" and texts(first)[-1] == "Note 05"
    second = timeline.contact_timeline(conn, contact["id"], offset=25)
    assert texts(second) == ["Note 04", "Note 03", "Note 02", "Note 01", "Note 00"]
    assert second["has_more"] is False


def test_paging_merges_activities_and_events_in_order(make, conn):
    deal = make.deal()
    stages = ["qualified", "proposal", "negotiation", "proposal"] * 5
    for i in range(40):
        if i % 2:
            deal_service.update_deal(conn, deal["id"], {"stage": stages[i // 2]}, TODAY, at(i))
        else:
            make.activity(f"A{i:02}", deal_id=deal["id"], occurred_at=at(i))
    whole = timeline.deal_timeline(conn, deal["id"], limit=100)["entries"]
    paged = (
        timeline.deal_timeline(conn, deal["id"])["entries"]
        + timeline.deal_timeline(conn, deal["id"], offset=25)["entries"]
    )
    assert [e["key"] for e in paged] == [e["key"] for e in whole]
    times = [e["occurred_at"] for e in whole]
    assert times == sorted(times, reverse=True)


def test_an_organization_timeline_holds_its_contacts_and_deals_entries_once(make, conn):
    org = make.org()
    ada = make.contact("Ada", organization_id=org["id"])
    deal = make.deal("Acme renewal", organization_id=org["id"], contact_id=ada["id"])
    outsider = make.contact("Outsider")
    make.activity("Ada note", contact_id=ada["id"], occurred_at=at(0))
    make.activity("On both", deal_id=deal["id"], occurred_at=at(10))
    make.activity("Outsider note", contact_id=outsider["id"], occurred_at=at(15))
    deal_service.update_deal(conn, deal["id"], {"stage": "won"}, TODAY, at(20))
    page = timeline.organization_timeline(conn, org["id"])
    assert texts(page) == [
        "Became a customer (won Acme renewal)",
        "Moved from New to Won",
        "On both",
        "Ada note",
    ]
    assert page["total"] == 4
    # Each entry says which contact or deal it belongs to.
    on_both = page["entries"][2]
    assert (on_both["contact_name"], on_both["deal_name"]) == ("Ada", "Acme renewal")
    assert page["entries"][1]["deal_name"] == "Acme renewal"


def test_an_organization_timeline_includes_a_deal_whose_contact_is_elsewhere(make, conn):
    org = make.org()
    outsider = make.contact("Outsider")
    deal = make.deal(organization_id=org["id"], contact_id=outsider["id"])
    make.activity("On the deal", deal_id=deal["id"], occurred_at=at(0))
    assert texts(timeline.organization_timeline(conn, org["id"])) == ["On the deal"]


def test_last_activity_dates(make, conn):
    org = make.org()
    quiet_org = make.org("Quiet Ltd")
    ada = make.contact("Ada", organization_id=org["id"])
    bob = make.contact("Bob", organization_id=org["id"])
    deal = make.deal(organization_id=org["id"])
    quiet_deal = make.deal("Quiet deal")
    make.activity("Old", contact_id=ada["id"], occurred_at=at(0))
    make.activity("Newer", contact_id=ada["id"], occurred_at=at(60))
    deal_service.update_deal(conn, deal["id"], {"stage": "proposal"}, TODAY, at(90))

    contacts_last = timeline.contact_last_activity(conn)
    deals_last = timeline.deal_last_activity(conn)
    orgs_last = timeline.organization_last_activity(conn)
    assert contacts_last[ada["id"]] == at(60)
    assert bob["id"] not in contacts_last
    assert deals_last[deal["id"]] == at(90)
    assert quiet_deal["id"] not in deals_last
    assert orgs_last[org["id"]] == at(90)
    assert quiet_org["id"] not in orgs_last


def test_last_activity_counts_customer_entries_for_contacts(make, conn):
    ada = make.contact("Ada")
    deal = make.deal(contact_id=ada["id"])
    deal_service.update_deal(conn, deal["id"], {"stage": "won"}, TODAY, NOW)
    assert timeline.contact_last_activity(conn)[ada["id"]] == NOW


def test_recent_entries_are_the_latest_ten_newest_first(make, conn):
    contact = make.contact()
    deal = make.deal(contact_id=contact["id"])
    for i in range(8):
        make.activity(f"Note {i}", contact_id=contact["id"], occurred_at=at(i))
    deal_service.update_deal(conn, deal["id"], {"stage": "qualified"}, TODAY, at(100))
    for i in range(8, 12):
        make.activity(f"Note {i}", contact_id=contact["id"], occurred_at=at(i))
    recent = timeline.recent_entries(conn)
    assert [e["text"] for e in recent] == [
        "Moved from New to Qualified",
        "Note 11",
        "Note 10",
        "Note 9",
        "Note 8",
        "Note 7",
        "Note 6",
        "Note 5",
        "Note 4",
        "Note 3",
    ]
