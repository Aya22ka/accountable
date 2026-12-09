from datetime import date

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.routers.deps import get_now, get_today

from .conftest import NOW, TODAY


@pytest.fixture
def client(engine):
    """An app on an empty database (the file exists, so no sample data), with today fixed."""
    app = create_app()
    app.dependency_overrides[get_today] = lambda: TODAY
    app.dependency_overrides[get_now] = lambda: NOW
    with TestClient(app) as test_client:
        yield test_client


def ok(reply, code=200):
    assert reply.status_code == code, reply.text
    return reply.json() if reply.content else None


def make_org(client, name="Acme Corp", **fields):
    return ok(client.post("/api/organizations", json={"name": name, **fields}), 201)


def make_contact(client, name="Ada Lovelace", **fields):
    return ok(client.post("/api/contacts", json={"name": name, **fields}), 201)


def make_deal(client, name="Acme renewal", **fields):
    body = {"name": name, "value": 48_000, "close_date": "2027-01-15", **fields}
    return ok(client.post("/api/deals", json=body), 201)


# Organizations


def test_organizations_crud(client):
    org = make_org(client, website="https://acme.example", industry="Software", notes="Big")
    assert set(org) >= {"id", "name", "website", "industry", "notes", "created_at", "updated_at"}
    assert org["created_at"].endswith("Z")
    contact = make_contact(client, organization_id=org["id"])
    make_deal(client, organization_id=org["id"], contact_id=contact["id"], stage="proposal")
    make_deal(client, "Won one", organization_id=org["id"], stage="won")

    rows = ok(client.get("/api/organizations"))
    assert len(rows) == 1
    row = rows[0]
    assert (row["contact_count"], row["open_deal_count"], row["open_pipeline"]) == (1, 1, 48_000)
    assert row["last_activity_at"] is None

    detail = ok(client.get(f"/api/organizations/{org['id']}"))
    assert [c["name"] for c in detail["contacts"]] == ["Ada Lovelace"]
    assert sorted(d["name"] for d in detail["deals"]) == ["Acme renewal", "Won one"]
    assert detail["open_follow_ups"] == []

    edited = ok(client.patch(f"/api/organizations/{org['id']}", json={"name": "Acme Inc", "notes": ""}))
    assert edited["name"] == "Acme Inc" and edited["notes"] is None and edited["industry"] == "Software"

    impact = ok(client.get(f"/api/organizations/{org['id']}/delete-impact"))
    assert impact == {"name": "Acme Inc", "contacts_kept": 1, "deals_kept": 2}
    ok(client.delete(f"/api/organizations/{org['id']}"), 204)
    assert client.get(f"/api/organizations/{org['id']}").status_code == 404
    assert ok(client.get(f"/api/contacts/{contact['id']}"))["organization_id"] is None


def test_organization_timeline(client):
    org = make_org(client)
    contact = make_contact(client, organization_id=org["id"])
    ok(client.post("/api/activities", json={"description": "Called", "contact_id": contact["id"], "type": "call"}), 201)
    page = ok(client.get(f"/api/organizations/{org['id']}/timeline"))
    assert page["total"] == 1 and page["has_more"] is False and page["offset"] == 0
    entry = page["entries"][0]
    assert (entry["kind"], entry["text"], entry["contact_name"], entry["editable"]) == ("call", "Called", "Ada Lovelace", True)
    assert ok(client.get(f"/api/organizations/{org['id']}/timeline?offset=25"))["entries"] == []


# Contacts


def test_contacts_crud_and_status_filter(client):
    org = make_org(client)
    ada = make_contact(client, organization_id=org["id"], email="ada@acme.example", job_title="CFO")
    assert ada["status"] == "lead"
    make_contact(client, "Bob", status="customer")
    make_contact(client, "Cy", status="qualified")

    assert [c["name"] for c in ok(client.get("/api/contacts"))] == ["Ada Lovelace", "Bob", "Cy"]
    assert [c["name"] for c in ok(client.get("/api/contacts?status=customer"))] == ["Bob"]
    assert [c["name"] for c in ok(client.get("/api/contacts?status=lead"))] == ["Ada Lovelace"]
    assert ok(client.get("/api/contacts"))[0]["organization_name"] == "Acme Corp"
    assert client.get("/api/contacts?status=friend").status_code == 422

    detail = ok(client.get(f"/api/contacts/{ada['id']}"))
    assert detail["deals"] == [] and detail["open_follow_ups"] == [] and detail["organization_name"] == "Acme Corp"

    edited = ok(client.patch(f"/api/contacts/{ada['id']}", json={"status": "qualified", "phone": "+1 555 0100"}))
    assert edited["status"] == "qualified" and edited["phone"] == "+1 555 0100"

    deal = make_deal(client, contact_id=ada["id"])
    ok(client.post("/api/activities", json={"description": "Note", "contact_id": ada["id"]}), 201)
    impact = ok(client.get(f"/api/contacts/{ada['id']}/delete-impact"))
    assert impact == {
        "name": "Ada Lovelace",
        "deals_kept": 1,
        "activities_deleted": 1,
        "activities_kept": 0,
        "customer_entries_deleted": 0,
    }
    ok(client.delete(f"/api/contacts/{ada['id']}"), 204)
    assert ok(client.get(f"/api/deals/{deal['id']}"))["contact_id"] is None


def test_contact_timeline(client):
    contact = make_contact(client)
    deal = make_deal(client, contact_id=contact["id"])
    ok(client.post("/api/activities", json={"description": "On the deal", "deal_id": deal["id"]}), 201)
    ok(client.patch(f"/api/deals/{deal['id']}", json={"stage": "won"}))
    page = ok(client.get(f"/api/contacts/{contact['id']}/timeline"))
    assert [e["text"] for e in page["entries"]] == ["Became a customer (won Acme renewal)", "On the deal"]
    assert page["entries"][0]["editable"] is False


# Deals


def test_deals_crud(client):
    org = make_org(client)
    ada = make_contact(client, organization_id=org["id"])
    deal = make_deal(client, organization_id=org["id"], contact_id=ada["id"], stage="negotiation")
    assert deal["probability"] == 75 and deal["expected_revenue"] == 36_000
    assert deal["organization_name"] == "Acme Corp" and deal["contact_name"] == "Ada Lovelace"
    assert deal["late"] is False and deal["open_follow_ups"] == []

    listed = ok(client.get("/api/deals"))
    assert len(listed) == 1
    assert set(listed[0]) >= {"name", "organization_name", "contact_name", "stage", "value", "probability",
                              "expected_revenue", "close_date", "late", "last_activity_at"}

    late = ok(client.patch(f"/api/deals/{deal['id']}", json={"close_date": "2026-12-01"}))
    assert late["late"] is True

    impact = ok(client.get(f"/api/deals/{deal['id']}/delete-impact"))
    assert impact == {"name": "Acme renewal", "stage_entries_deleted": 0, "activities_deleted": 0,
                      "activities_kept": 0, "customer_entries_kept": 0}
    ok(client.delete(f"/api/deals/{deal['id']}"), 204)
    assert client.get(f"/api/deals/{deal['id']}").json() == {"detail": "That deal no longer exists"}


def test_patch_on_stage_follows_the_same_rules_as_move(client):
    contact = make_contact(client)
    by_patch = make_deal(client, "By patch", contact_id=contact["id"], close_date="2027-03-01")
    other = make_contact(client, "Bob")
    by_move = make_deal(client, "By move", contact_id=other["id"], close_date="2027-03-01")

    patched = ok(client.patch(f"/api/deals/{by_patch['id']}", json={"stage": "won"}))
    moved = ok(client.post(f"/api/deals/{by_move['id']}/move", json={"stage": "won"}))
    for result in (patched, moved):
        assert result["stage"] == "won"
        assert result["probability"] == 100
        assert result["close_date"] == TODAY.isoformat()
        assert result["furthest_stage"] == "won"
    for c in (contact, other):
        assert ok(client.get(f"/api/contacts/{c['id']}"))["status"] == "customer"
    for d in (by_patch, by_move):
        texts = [e["text"] for e in ok(client.get(f"/api/deals/{d['id']}/timeline"))["entries"]]
        assert texts == ["Moved from New to Won"]


def test_move_and_pipeline(client):
    a = make_deal(client, "A", stage="qualified")
    b = make_deal(client, "B", stage="qualified")  # on top of A
    c = make_deal(client, "C", stage="new")
    moved = ok(client.post(f"/api/deals/{c['id']}/move", json={"stage": "qualified", "before_id": b["id"], "after_id": a["id"]}))
    assert moved["stage"] == "qualified" and moved["probability"] == 25
    board = ok(client.get("/api/pipeline"))
    assert [(d["stage"], d["name"]) for d in board["deals"]] == [("qualified", "B"), ("qualified", "C"), ("qualified", "A")]
    assert board["today"] == TODAY.isoformat() and board["closed_since"] == "2026-09-10"
    assert client.post("/api/deals/999/move", json={"stage": "new"}).json() == {"detail": "That deal no longer exists"}


def test_deal_timeline_pages(client):
    deal = make_deal(client)
    for i in range(27):
        ok(client.post("/api/activities", json={"description": f"Note {i}", "deal_id": deal["id"],
                                                "occurred_at": f"2026-11-01T09:{i:02}:00Z"}), 201)
    first = ok(client.get(f"/api/deals/{deal['id']}/timeline"))
    assert len(first["entries"]) == 25 and first["has_more"] is True and first["total"] == 27
    second = ok(client.get(f"/api/deals/{deal['id']}/timeline?offset=25"))
    assert [e["text"] for e in second["entries"]] == ["Note 1", "Note 0"]
    assert second["entries"][0]["occurred_at"] == "2026-11-01T09:01:00Z"


# Activities


def test_activities(client):
    contact = make_contact(client)
    deal = make_deal(client, contact_id=contact["id"])
    created = ok(client.post("/api/activities", json={
        "type": "email", "description": "Sent pricing", "deal_id": deal["id"],
        "occurred_at": "2026-12-09T15:30:00+01:00", "follow_up_date": "2026-12-11",
    }), 201)
    assert created["contact_id"] == contact["id"] and created["deal_id"] == deal["id"]
    assert created["occurred_at"] == "2026-12-09T14:30:00Z"
    assert created["done"] is False

    follow_ups = ok(client.get(f"/api/contacts/{contact['id']}"))["open_follow_ups"]
    assert [(f["text"], f["overdue"]) for f in follow_ups] == [("Sent pricing", False)]

    done = ok(client.patch(f"/api/activities/{created['id']}", json={"done": True}))
    assert done["done"] is True
    assert ok(client.get(f"/api/deals/{deal['id']}"))["open_follow_ups"] == []

    ok(client.delete(f"/api/activities/{created['id']}"), 204)
    assert client.get(f"/api/activities/{created['id']}").status_code == 404
    assert client.delete(f"/api/activities/{created['id']}").json() == {"detail": "That activity no longer exists"}


def test_an_activity_needs_a_contact_or_a_deal(client):
    reply = client.post("/api/activities", json={"description": "Lonely"})
    assert reply.status_code == 422
    assert reply.json()["field"] == "contact_id"


# Dashboard


@pytest.mark.parametrize("range_key, months", [("3m", 3), ("6m", 6), ("12m", 12), ("ytd", 12)])
def test_dashboard_for_each_range(client, range_key, months):
    contact = make_contact(client)
    make_deal(client, "Open", stage="proposal", value=10_000)
    won = make_deal(client, "Winner", contact_id=contact["id"], value=20_000)
    ok(client.patch(f"/api/deals/{won['id']}", json={"stage": "won"}))
    ok(client.post("/api/activities", json={"description": "Soon", "contact_id": contact["id"], "follow_up_date": "2026-12-10"}), 201)
    result = ok(client.get(f"/api/dashboard?range={range_key}"))
    assert result["range"] == range_key and len(result["months"]) == months
    assert result["months"][-1] == {"month": "2026-12", "revenue_won": 20_000, "deals_won": 1, "deals_lost": 0}
    assert result["revenue_won"] == 20_000 and result["deals_won"] == 1
    assert result["open_pipeline"] == {"value": 10_000, "expected_revenue": 5_000, "count": 1, "late": 0}
    assert [s["stage"] for s in result["by_stage"]] == ["new", "qualified", "proposal", "negotiation"]
    assert [f["stage"] for f in result["funnel"]] == ["new", "qualified", "proposal", "negotiation", "won"]
    assert [f["text"] for f in result["follow_ups"]["coming_up"]] == ["Soon"]
    assert result["recent"][0]["text"] in {"Soon", "Became a customer (won Winner)", "Moved from New to Won"}


def test_dashboard_defaults_to_12_months_and_refuses_other_ranges(client):
    assert ok(client.get("/api/dashboard"))["range"] == "12m"
    reply = client.get("/api/dashboard?range=2y")
    assert reply.status_code == 422 and reply.json()["field"] == "range"


# Errors


@pytest.mark.parametrize(
    "path, message",
    [
        ("/api/organizations/999", "That organization no longer exists"),
        ("/api/contacts/999", "That contact no longer exists"),
        ("/api/deals/999", "That deal no longer exists"),
        ("/api/deals/999/timeline", "That deal no longer exists"),
        ("/api/contacts/999/delete-impact", "That contact no longer exists"),
        ("/api/organizations/999/timeline", "That organization no longer exists"),
    ],
)
def test_missing_records_return_404_in_plain_words(client, path, message):
    reply = client.get(path)
    assert reply.status_code == 404
    assert reply.json() == {"detail": message}


@pytest.mark.parametrize(
    "body, field, message",
    [
        ({"value": 100, "close_date": "2027-01-01"}, "name", "Enter a name"),
        ({"name": "  ", "value": 100, "close_date": "2027-01-01"}, "name", "Enter a name"),
        ({"name": "X", "close_date": "2027-01-01"}, "value", "Enter a value in US dollars"),
        ({"name": "X", "value": -5, "close_date": "2027-01-01"}, "value", "Must be 0 or more"),
        ({"name": "X", "value": 12.5, "close_date": "2027-01-01"}, "value", "Enter a whole number"),
        ({"name": "X", "value": 100, "close_date": "2027-01-01", "probability": 101}, "probability", "Must be 100 or less"),
        ({"name": "X", "value": 100}, "close_date", "Enter a close date"),
        ({"name": "X", "value": 100, "close_date": "soon"}, "close_date", "Enter a date"),
        ({"name": "X", "value": 100, "close_date": "2027-01-01", "stage": "maybe"}, "stage", "Choose a stage"),
        ({"name": "X", "value": 100, "close_date": "2027-01-01", "organization_id": 42}, "organization_id",
         "That organization no longer exists"),
    ],
)
def test_bad_input_returns_422_with_the_field_and_a_plain_message(client, body, field, message):
    reply = client.post("/api/deals", json=body)
    assert reply.status_code == 422
    assert reply.json()["field"] == field
    assert reply.json()["detail"] == message


def test_patch_cannot_blank_a_required_field(client):
    deal = make_deal(client)
    for field in ("name", "value", "close_date"):
        reply = client.patch(f"/api/deals/{deal['id']}", json={field: None})
        assert reply.status_code == 422 and reply.json()["field"] == field


def test_the_reset_endpoint_is_absent_without_test_mode(client):
    reply = client.post("/api/test/reset")
    assert reply.status_code == 404


def test_the_reset_endpoint_works_in_test_mode(engine, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_TEST_MODE", "1")
    with TestClient(create_app()) as test_client:
        assert test_client.post("/api/test/reset").json() == {"status": "ok", "size": "sample"}
        assert len(test_client.get("/api/organizations").json()) == 15
        test_client.post("/api/test/reset?size=empty")
        assert test_client.get("/api/organizations").json() == []


def test_no_cors_headers_are_sent(client):
    reply = client.get("/api/deals", headers={"Origin": "http://evil.example"})
    assert not any(h.lower().startswith("access-control-") for h in reply.headers)
    preflight = client.options(
        "/api/deals", headers={"Origin": "http://evil.example", "Access-Control-Request-Method": "POST"}
    )
    assert not any(h.lower().startswith("access-control-") for h in preflight.headers)


def test_date_type_is_a_calendar_date(client):
    deal = make_deal(client, close_date="2027-02-28")
    assert deal["close_date"] == "2027-02-28"
    assert date.fromisoformat(deal["close_date"]) == date(2027, 2, 28)


def test_today_comes_from_the_server(client):
    assert ok(client.get("/api/today")) == {"today": "2026-12-09"}
