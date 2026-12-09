from datetime import date, datetime

import pytest

from app.errors import Invalid
from app.services import activities as activity_service
from app.services import deals as deal_service
from app.services import timeline

from .conftest import NOW, TODAY


def test_an_activity_on_a_deal_is_linked_to_its_main_contact_too(make):
    contact = make.contact()
    deal = make.deal(contact_id=contact["id"])
    activity = make.activity("Sent the proposal", deal_id=deal["id"], type="email")
    assert activity["deal_id"] == deal["id"]
    assert activity["contact_id"] == contact["id"]


def test_an_activity_on_a_deal_without_a_main_contact_links_only_the_deal(make):
    deal = make.deal()
    activity = make.activity(deal_id=deal["id"])
    assert activity["deal_id"] == deal["id"]
    assert activity["contact_id"] is None


def test_an_activity_on_a_contact_can_be_linked_to_one_of_their_deals(make):
    contact = make.contact()
    deal = make.deal(contact_id=contact["id"])
    activity = make.activity(contact_id=contact["id"], deal_id=deal["id"])
    assert (activity["contact_id"], activity["deal_id"]) == (contact["id"], deal["id"])


def test_an_activity_on_a_contact_cant_be_linked_to_someone_elses_deal(make, conn):
    contact = make.contact()
    other_deal = make.deal()
    with pytest.raises(Invalid) as error:
        activity_service.create_activity(
            conn, {"description": "x", "contact_id": contact["id"], "deal_id": other_deal["id"]}, NOW
        )
    assert error.value.field == "deal_id"


def test_an_activity_must_have_a_contact_or_a_deal(conn):
    with pytest.raises(Invalid) as error:
        activity_service.create_activity(conn, {"description": "Lonely note"}, NOW)
    assert error.value.field == "contact_id"


def test_description_is_required(make, conn):
    contact = make.contact()
    with pytest.raises(Invalid) as error:
        activity_service.create_activity(conn, {"description": " ", "contact_id": contact["id"]}, NOW)
    assert error.value.field == "description"


def test_when_defaults_to_now_and_type_to_note(make):
    activity = make.activity(contact_id=make.contact()["id"])
    assert activity["occurred_at"] == NOW
    assert activity["kind"] == "note"


def test_when_given_with_a_time_zone_is_stored_in_utc(make):
    from datetime import timedelta, timezone

    when = datetime(2026, 12, 9, 16, 30, tzinfo=timezone(timedelta(hours=2)))
    activity = make.activity(contact_id=make.contact()["id"], occurred_at=when)
    assert activity["occurred_at"] == datetime(2026, 12, 9, 14, 30)


def test_changing_a_deals_main_contact_leaves_earlier_activities_with_their_contact(make, conn):
    first = make.contact("First")
    second = make.contact("Second")
    deal = make.deal(contact_id=first["id"])
    earlier = make.activity("Before the change", deal_id=deal["id"])
    deal_service.update_deal(conn, deal["id"], {"contact_id": second["id"]}, TODAY, NOW)
    later = make.activity("After the change", deal_id=deal["id"])
    assert activity_service.get_activity(conn, earlier["id"])["contact_id"] == first["id"]
    assert later["contact_id"] == second["id"]


def test_edit_an_activity(make, conn):
    activity = make.activity(contact_id=make.contact()["id"])
    edited = activity_service.update_activity(
        conn, activity["id"], {"description": "Called back", "type": "call", "follow_up_date": date(2026, 12, 12)}
    )
    assert (edited["text"], edited["kind"], edited["follow_up_date"]) == ("Called back", "call", date(2026, 12, 12))


def test_removing_the_follow_up_date_clears_done(make, conn):
    activity = make.activity(contact_id=make.contact()["id"], follow_up_date=date(2026, 12, 12), done=True)
    assert activity["done"] is True
    edited = activity_service.update_activity(conn, activity["id"], {"follow_up_date": None})
    assert edited["done"] is False


def test_delete_an_activity(make, conn):
    from app.errors import NotFound

    activity = make.activity(contact_id=make.contact()["id"])
    activity_service.delete_activity(conn, activity["id"])
    with pytest.raises(NotFound):
        activity_service.get_activity(conn, activity["id"])


def _follow_up_texts(items):
    return [(i["text"], i["overdue"]) for i in items]


def test_open_follow_ups_for_a_contact_a_deal_and_an_organization(make, conn):
    org = make.org()
    contact = make.contact(organization_id=org["id"])
    deal = make.deal(organization_id=org["id"])  # no main contact
    other = make.contact("Someone else")
    make.activity("Far ahead", contact_id=contact["id"], follow_up_date=date(2027, 3, 1))
    make.activity("Overdue", contact_id=contact["id"], follow_up_date=date(2026, 12, 1))
    make.activity("Done already", contact_id=contact["id"], follow_up_date=date(2026, 12, 2), done=True)
    make.activity("No follow-up", contact_id=contact["id"])
    make.activity("Deal soon", deal_id=deal["id"], follow_up_date=date(2026, 12, 10))
    make.activity("Today", deal_id=deal["id"], follow_up_date=TODAY)
    make.activity("Not ours", contact_id=other["id"], follow_up_date=date(2026, 12, 11))

    assert _follow_up_texts(timeline.contact_follow_ups(conn, contact["id"], TODAY)) == [
        ("Overdue", True),
        ("Far ahead", False),
    ]
    assert _follow_up_texts(timeline.deal_follow_ups(conn, deal["id"], TODAY)) == [
        ("Today", False),
        ("Deal soon", False),
    ]
    assert _follow_up_texts(timeline.organization_follow_ups(conn, org["id"], TODAY)) == [
        ("Overdue", True),
        ("Today", False),
        ("Deal soon", False),
        ("Far ahead", False),
    ]
