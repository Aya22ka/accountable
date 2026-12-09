"""Sample data (spec 4.10), and the `npm run seed` command.

    npm run seed                     delete all data and load fresh sample data
    npm run seed -- --empty          delete all data and load nothing (asks first)
    npm run seed -- --empty --yes    the same, without asking (for the tests)
    npm run seed -- --large          3,000 records of each kind, for performance tests only

The same random seed is used every time, so the data is the same apart from its dates,
which are relative to the day it runs.
"""

from __future__ import annotations

import argparse
import random
import sys
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy import Connection, Engine, delete, insert

from . import clock
from .config import db_path
from .db import activities, contacts, create_tables, deals, events, make_engine, organizations
from .stages import FUNNEL_STAGES, OPEN_STAGES, USUAL_PROBABILITY

RANDOM_SEED = 20261209
POSITION_STEP = 1024.0

ORGANIZATIONS = [
    ("Northwind Logistics", "northwind-logistics.example", "Logistics", "Regional freight and warehousing across the Midwest."),
    ("Copperleaf Advisory", "copperleaf.example", "Professional services", "Audit and tax advisory. Small team, quick to decide."),
    ("Brightline Retail", "brightline-retail.example", "Retail", "Forty stores, moving their point of sale to the cloud."),
    ("Juniper Health", "juniperhealth.example", "Healthcare", "Outpatient clinics. Procurement goes through a committee."),
    ("Kestrel Labs", "kestrel-labs.example", "Software", "Data platform start-up, Series B."),
    ("Alder Manufacturing", "alder-mfg.example", "Manufacturing", "Machined parts for the automotive trade. Customer since spring."),
    ("Summit Outdoor", "summit-outdoor.example", "Retail", "Outdoor gear, online and in eight stores."),
    ("Pinewood Clinics", "pinewood-clinics.example", "Healthcare", "Family practices in three states."),
    ("Meridian Freight", "meridian-freight.example", "Logistics", "Long-haul trucking. Looking at a new TMS."),
    ("Oakridge Hospital", "oakridge-hospital.example", "Healthcare", "Teaching hospital. Analytics project led by the CFO."),
    ("Bluewater Retail", "bluewater-retail.example", "Retail", "Grocery chain with a loyalty scheme to rebuild."),
    ("Granite Legal", "granite-legal.example", "Professional services", "Law firm, 120 staff. Wants a document hub."),
    ("Vector Robotics", "vector-robotics.example", "Manufacturing", "Factory automation. Rolling out a new MES."),
    ("Crescent Foods", "crescent-foods.example", "Manufacturing", "Packaged foods. Supplier portal in scope."),
    ("Lumen Pharmacy", "lumen-pharmacy.example", "Healthcare", "Independent pharmacy network, 60 branches."),
]

FIRST_NAMES = [
    "Hannah", "Marcus", "Priya", "Dana", "Tomás", "Aisha", "Liam", "Mei", "Oluwaseun", "Sofia",
    "Daniel", "Grace", "Rahul", "Elena", "Kwame", "Chloe", "Mateo", "Fatima", "Noah", "Ingrid",
    "Samuel", "Yuki", "Isabel", "Owen", "Amara", "Lucas", "Nadia", "Ethan", "Leila", "Jonah",
    "Rosa", "Caleb", "Anika", "Felix", "Zara", "Hugo", "Maya", "Victor", "Imani", "Patrick",
    "Lena", "Arjun", "Clara", "Desmond", "Ruth",
]
LAST_NAMES = [
    "Okafor", "Lee", "Shah", "Whitfield", "Alvarez", "Rahman", "Murphy", "Chen", "Adeyemi", "Rossi",
    "Novak", "Kim", "Mehta", "Petrova", "Mensah", "Dubois", "García", "Haddad", "Fischer", "Larsen",
    "Brooks", "Tanaka", "Moreno", "Price", "Nwosu", "Silva", "Karimi", "Walsh", "Aziz", "Bennett",
    "Costa", "Hughes", "Iyer", "Weber", "Malik", "Laurent", "Patel", "Andersen", "Diallo", "Quinn",
    "Vogel", "Rao", "Jensen", "Ogunleye", "Stein",
]
JOB_TITLES = [
    "Head of Operations", "Procurement Manager", "CFO", "IT Director", "Operations Manager",
    "COO", "Finance Director", "Head of IT", "Practice Manager", "VP Sales",
    "Office Manager", "Supply Chain Lead", "CEO", "Project Manager", "Head of Digital",
]
DEAL_PRODUCTS = [
    "renewal", "fleet tracking", "data platform", "analytics", "POS rollout", "ecommerce",
    "patient portal", "supply portal", "network", "expansion", "document hub", "loyalty",
    "audit tools", "onboarding", "support plan", "integration", "pilot", "upgrade", "training",
    "retainer", "MES", "TMS", "order", "licences",
]
CALLS = [
    "Intro call", "Discussed the rollout timeline", "Walked through pricing options", "Left a voicemail",
    "Checked in on the pilot", "Call with the finance team", "Answered questions about support",
    "Reviewed the scope with their IT lead",
]
EMAILS = [
    "Sent revised pricing", "Sent case studies", "Shared the onboarding plan", "Sent the contract for review",
    "Answered questions about integrations", "Sent the security questionnaire", "Sent meeting notes",
]
NOTES = [
    "Budget confirmed for next year", "Decision maker is the COO", "Comparing us with two other vendors",
    "Prefers email over calls", "Renewal comes up in spring", "Wants references from the same industry",
    "Legal review takes about two weeks", "Happy with the trial so far",
]
OVERDUE_FOLLOW_UPS = [
    ("note", "Chase the signed statement of work"),
    ("call", "Call back about the revised quote"),
    ("email", "Send case studies"),
    ("call", "Confirm the pilot start date"),
    ("email", "Check the security questionnaire is back"),
]
COMING_UP_FOLLOW_UPS = [
    ("call", "Negotiation call with procurement"),
    ("call", "Demo for the operations team"),
    ("email", "Follow up on the proposal"),
    ("call", "Intro call"),
    ("email", "Send the renewal quote"),
    ("note", "Book the onsite visit"),
    ("email", "Review the contract changes"),
    ("call", "Check in after the trial"),
]


@dataclass
class Plan:
    """The sample data, built in memory before it's written."""

    organizations: list[dict[str, Any]] = field(default_factory=list)
    contacts: list[dict[str, Any]] = field(default_factory=list)
    deals: list[dict[str, Any]] = field(default_factory=list)
    activities: list[dict[str, Any]] = field(default_factory=list)
    events: list[dict[str, Any]] = field(default_factory=list)


def _at(day: date, hour: int, minute: int = 0) -> datetime:
    return datetime.combine(day, time(hour, minute))


def _months_back(today: date, count: int) -> date:
    index = today.year * 12 + today.month - 1 - count
    return date(index // 12, index % 12 + 1, 1)


def _between(rng: random.Random, start: datetime, end: datetime) -> datetime:
    if end <= start:
        return start
    seconds = int((end - start).total_seconds())
    moment = start + timedelta(seconds=rng.randint(0, seconds))
    return moment.replace(second=0, microsecond=0)


def build_sample(today: date, now: datetime) -> Plan:
    rng = random.Random(RANDOM_SEED)
    plan = Plan()
    long_ago = now - timedelta(days=430)

    # Organizations
    for i, (name, website, industry, notes) in enumerate(ORGANIZATIONS, start=1):
        plan.organizations.append(
            {"id": i, "name": name, "website": f"https://{website}", "industry": industry, "notes": notes,
             "created_at": long_ago + timedelta(days=i), "updated_at": long_ago + timedelta(days=i)}
        )

    # Contacts: 3 per organization, then 5 without one. Statuses are set below.
    names = list(zip(FIRST_NAMES, LAST_NAMES))
    for i, (first, last) in enumerate(names, start=1):
        org_id = (i - 1) // 3 + 1 if i <= 40 else None
        domain = ORGANIZATIONS[org_id - 1][1] if org_id else "mail.example"
        email_name = f"{first}.{last}".lower().replace("á", "a").replace("í", "i")
        plan.contacts.append(
            {"id": i, "name": f"{first} {last}", "email": f"{email_name}@{domain}",
             "phone": f"+1 555 01{i:02} {rng.randint(100, 999)}", "job_title": rng.choice(JOB_TITLES),
             "organization_id": org_id, "status": "lead",
             "created_at": long_ago + timedelta(days=20 + i), "updated_at": long_ago + timedelta(days=20 + i)}
        )
    contacts_by_org: dict[int | None, list[dict[str, Any]]] = {}
    for c in plan.contacts:
        contacts_by_org.setdefault(c["organization_id"], []).append(c)

    # Which contacts are customers (15), qualified (10) and leads (20).
    shuffled = plan.contacts[:]
    rng.shuffle(shuffled)
    customers, qualified, leads = shuffled[:15], shuffled[15:25], shuffled[25:]
    for c in customers:
        c["status"] = "customer"
    for c in qualified:
        c["status"] = "qualified"
    won_contacts = [c for c in customers if c["organization_id"] is not None][:13]

    used_names: set[str] = set()

    def deal_name(org_id: int | None) -> str:
        base = ORGANIZATIONS[org_id - 1][0].split()[0] if org_id else rng.choice(["Independent", "Direct"])
        for _ in range(50):
            name = f"{base} {rng.choice(DEAL_PRODUCTS)}"
            if name not in used_names:
                used_names.add(name)
                return name
        name = f"{base} project {len(used_names)}"
        used_names.add(name)
        return name

    def value() -> int:
        return rng.choice([2_000, 4_500, 8_000, 9_500, 12_000, 18_000, 22_500, 24_000, 36_000, 38_500, 41_000,
                           48_000, 54_000, 58_000, 64_000, 68_000, 74_000, 96_000, 112_000, 150_000, 250_000])

    def new_deal(stage: str, contact: dict[str, Any] | None, close_date: date, created: datetime,
                 org_id: int | None = None) -> dict[str, Any]:
        org = contact["organization_id"] if contact else org_id
        deal = {"id": len(plan.deals) + 1, "name": deal_name(org), "organization_id": org,
                "contact_id": contact["id"] if contact else None, "stage": stage, "value": value(),
                "probability": USUAL_PROBABILITY[stage], "close_date": close_date, "position": 0.0,
                "furthest_stage": "new", "created_at": created, "updated_at": created}
        plan.deals.append(deal)
        return deal

    def history(deal: dict[str, Any], path: list[str], end: datetime) -> None:
        """Stage-change events from `path` (which starts at "new"), spread between creation and `end`."""
        start = deal["created_at"]
        steps = len(path) - 1
        for n in range(1, len(path)):
            if n == steps:
                moment = end
            else:
                moment = start + (end - start) * n / (steps + 0.5)
                moment = moment.replace(second=0, microsecond=0)
            plan.events.append({"kind": "stage_change", "deal_id": deal["id"], "contact_id": None,
                                "from_stage": path[n - 1], "to_stage": path[n], "deal_name": deal["name"],
                                "occurred_at": moment})
            deal["updated_at"] = moment
        for stage in path:
            if stage in FUNNEL_STAGES and FUNNEL_STAGES.index(stage) > FUNNEL_STAGES.index(deal["furthest_stage"]):
                deal["furthest_stage"] = stage

    def close_day(month_start: date) -> date:
        if month_start.year == today.year and month_start.month == today.month:
            return month_start.replace(day=rng.randint(1, today.day))
        return month_start.replace(day=rng.randint(1, 28))

    # Won and lost deals: two wins and one loss in each of the past 12 months, this month included.
    first_win: dict[int, dict[str, Any]] = {}
    for back in range(11, -1, -1):
        month = _months_back(today, back)
        for _ in range(2):
            contact = rng.choice(won_contacts)
            closed = close_day(month)
            created = _at(closed - timedelta(days=rng.randint(25, 110)), 10)
            deal = new_deal("won", contact, closed, created)
            path = ["new", "qualified", "proposal", "negotiation", "won"]
            if rng.random() < 0.3:
                path.remove("qualified")
            closed_at = min(_at(closed, rng.randint(9, 16), rng.choice([0, 15, 30, 45])), now - timedelta(minutes=30))
            history(deal, path, closed_at)
            if contact["id"] not in first_win or closed_at < first_win[contact["id"]]["at"]:
                first_win[contact["id"]] = {"deal": deal, "at": closed_at}
        lost_contact = rng.choice(qualified + leads)
        closed = close_day(month)
        created = _at(closed - timedelta(days=rng.randint(20, 90)), 11)
        deal = new_deal("lost", lost_contact, closed, created)
        reached = rng.choice(OPEN_STAGES)
        path = list(OPEN_STAGES[: OPEN_STAGES.index(reached) + 1]) + ["lost"]
        history(deal, path, min(_at(closed, 15), now - timedelta(minutes=45)))

    # "Became a customer" when each customer won their first deal.
    for contact_id, first in first_win.items():
        plan.events.append({"kind": "became_customer", "deal_id": first["deal"]["id"], "contact_id": contact_id,
                            "from_stage": None, "to_stage": None, "deal_name": first["deal"]["name"],
                            "occurred_at": first["at"]})

    # Open deals: 7 New, 6 Qualified, 6 Proposal, 5 Negotiation; 5 of them late.
    open_plan = ["new"] * 7 + ["qualified"] * 6 + ["proposal"] * 6 + ["negotiation"] * 5
    late_slots = {1, 8, 14, 19, 22}
    open_contacts = [c for c in qualified + leads + customers if c["organization_id"] is not None]
    for i, stage in enumerate(open_plan):
        if i in late_slots:
            close_date = today - timedelta(days=rng.randint(2, 21))
        else:
            close_date = today + timedelta(days=rng.randint(4, 92))
        contact = open_contacts[i % len(open_contacts)] if i not in (5, 16) else None
        org_id = None if contact else (i % 15) + 1
        created = _at(today - timedelta(days=rng.randint(12, 120)), 9, 30)
        deal = new_deal(stage, contact, close_date, created, org_id=org_id)
        path = list(OPEN_STAGES[: OPEN_STAGES.index(stage) + 1])
        last_move = now - timedelta(hours=rng.randint(2, 24 * 10))
        history(deal, path, max(last_move, created + timedelta(days=1)))
    # Two hand-set probabilities.
    open_deals = [d for d in plan.deals if d["stage"] in OPEN_STAGES]
    open_deals[9]["probability"] = 40
    open_deals[17]["probability"] = 60

    # Positions: board order within each stage.
    for stage in ("new", "qualified", "proposal", "negotiation", "won", "lost"):
        in_stage = [d for d in plan.deals if d["stage"] == stage]
        in_stage.sort(key=lambda d: d["close_date"], reverse=stage in ("won", "lost"))
        for n, deal in enumerate(in_stage):
            deal["position"] = n * POSITION_STEP

    # Activities on deals (linked to the main contact too, ACT-2)
    def add_activity(kind: str, text: str, when: datetime, contact_id: int | None, deal_id: int | None,
                     follow_up: date | None = None, done: bool = False) -> None:
        plan.activities.append({"type": kind, "description": text, "occurred_at": when, "contact_id": contact_id,
                                "deal_id": deal_id, "follow_up_date": follow_up, "done": done,
                                "created_at": when, "updated_at": when})

    pools = {"call": CALLS, "email": EMAILS, "note": NOTES}
    for deal in plan.deals:
        end = _at(deal["close_date"], 17) if deal["stage"] in ("won", "lost") else now - timedelta(minutes=20)
        end = min(end, now - timedelta(minutes=20))
        for _ in range(rng.choice([1, 1, 2, 2, 2, 3])):
            kind = rng.choice(["call", "call", "email", "email", "note"])
            add_activity(kind, rng.choice(pools[kind]), _between(rng, deal["created_at"], end),
                         deal["contact_id"], deal["id"])

    # Activities on contacts only
    for contact in rng.sample(plan.contacts, 28):
        kind = rng.choice(["call", "email", "note"])
        add_activity(kind, rng.choice(pools[kind]), _between(rng, now - timedelta(days=150), now - timedelta(hours=3)),
                     contact["id"], None)

    # Follow-ups: 5 overdue, 8 coming up, 8 done, 3 further ahead.
    open_with_contact = [d for d in open_deals if d["contact_id"]]
    for n, (kind, text) in enumerate(OVERDUE_FOLLOW_UPS):
        deal = open_with_contact[n]
        due = today - timedelta(days=n + 1)
        add_activity(kind, text, _at(due - timedelta(days=rng.randint(3, 10)), 10, 15), deal["contact_id"], deal["id"], due)
    for n, (kind, text) in enumerate(COMING_UP_FOLLOW_UPS):
        due = today + timedelta(days=min(n, 7))
        if n % 3 == 2:
            lead = leads[n]
            add_activity(kind, text, now - timedelta(days=rng.randint(1, 6), hours=n), lead["id"], None, due)
        else:
            deal = open_with_contact[5 + n]
            add_activity(kind, text, now - timedelta(days=rng.randint(1, 6), hours=n), deal["contact_id"], deal["id"], due)
    for n in range(8):
        deal = plan.deals[n * 4]
        due = min(deal["close_date"] - timedelta(days=5), today - timedelta(days=2))
        add_activity("call", "Follow up on the proposal", _at(due - timedelta(days=7), 14), deal["contact_id"],
                     deal["id"], due, done=True)
    for n in range(3):
        contact = customers[n]
        due = today + timedelta(days=14 + n * 9)
        add_activity("note", "Renewal check-in", now - timedelta(days=2, hours=n), contact["id"], None, due)

    # A few very recent ones, so recent activity looks alive.
    recent_deal = open_with_contact[-1]
    add_activity("call", "Discussed the Q1 rollout timeline", now - timedelta(hours=3), recent_deal["contact_id"], recent_deal["id"])
    add_activity("email", "Sent revised pricing", now - timedelta(hours=26), open_with_contact[-2]["contact_id"], open_with_contact[-2]["id"])

    # Activities can't be dated before their contact or organization existed in the sample.
    for activity in plan.activities:
        activity["occurred_at"] = min(activity["occurred_at"], now)

    return plan


def build_large(today: date, now: datetime, count: int = 3000) -> Plan:
    """3,000 records of each kind, for the performance tests."""
    rng = random.Random(RANDOM_SEED + 1)
    plan = Plan()
    stamp = now - timedelta(days=200)
    stages = ["new", "qualified", "proposal", "negotiation", "won", "lost"]
    for i in range(1, count + 1):
        plan.organizations.append({"id": i, "name": f"Company {i:04}", "website": f"https://company{i}.example",
                                   "industry": rng.choice(["Software", "Retail", "Healthcare", "Logistics",
                                                           "Manufacturing", "Professional services"]),
                                   "notes": None, "created_at": stamp, "updated_at": stamp})
    for i in range(1, count + 1):
        plan.contacts.append({"id": i, "name": f"{rng.choice(FIRST_NAMES)} {rng.choice(LAST_NAMES)} {i}",
                              "email": f"person{i}@company{i}.example", "phone": f"+1 555 {i:04}",
                              "job_title": rng.choice(JOB_TITLES), "organization_id": rng.randint(1, count),
                              "status": rng.choice(["lead", "qualified", "customer"]),
                              "created_at": stamp, "updated_at": stamp})
    counters = {s: 0 for s in stages}
    for i in range(1, count + 1):
        stage = rng.choice(stages)
        if stage in ("won", "lost"):
            close_date = today - timedelta(days=rng.randint(0, 360))
        else:
            close_date = today + timedelta(days=rng.randint(-20, 90))
        counters[stage] += 1
        furthest = stage if stage != "lost" else rng.choice(OPEN_STAGES)
        plan.deals.append({"id": i, "name": f"Deal {i:04}", "organization_id": rng.randint(1, count),
                           "contact_id": rng.randint(1, count), "stage": stage,
                           "value": rng.randint(2, 250) * 1000, "probability": USUAL_PROBABILITY[stage],
                           "close_date": close_date, "position": counters[stage] * POSITION_STEP,
                           "furthest_stage": furthest, "created_at": now - timedelta(days=rng.randint(1, 400)),
                           "updated_at": stamp})
        plan.events.append({"kind": "stage_change", "deal_id": i, "contact_id": None, "from_stage": "new",
                            "to_stage": stage, "deal_name": f"Deal {i:04}",
                            "occurred_at": now - timedelta(days=rng.randint(0, 300))})
    for i in range(1, count + 1):
        when = now - timedelta(minutes=rng.randint(10, 60 * 24 * 300))
        follow_up = today + timedelta(days=rng.randint(-10, 30)) if i % 10 == 0 else None
        plan.activities.append({"type": rng.choice(["note", "call", "email"]), "description": f"Activity {i}",
                                "occurred_at": when, "contact_id": rng.randint(1, count),
                                "deal_id": rng.randint(1, count) if i % 2 else None,
                                "follow_up_date": follow_up, "done": False, "created_at": when, "updated_at": when})
    return plan


def clear(conn: Connection) -> None:
    """Deletes every record, children first."""
    for table in (events, activities, deals, contacts, organizations):
        conn.execute(delete(table))


def write(conn: Connection, plan: Plan, now: datetime) -> None:
    for table, rows in (
        (organizations, plan.organizations),
        (contacts, plan.contacts),
        (deals, plan.deals),
        (activities, plan.activities),
        (events, [{**e, "created_at": e["occurred_at"], "updated_at": e["occurred_at"]} for e in plan.events]),
    ):
        if rows:
            conn.execute(insert(table), rows)


def load(engine: Engine, kind: str = "sample", today: date | None = None, now: datetime | None = None) -> None:
    """Replaces all data, in one transaction: "sample", "large" or "empty"."""
    today = today or clock.today()
    now = now or clock.now()
    create_tables(engine)
    with engine.begin() as conn:
        clear(conn)
        if kind == "sample":
            write(conn, build_sample(today, now), now)
        elif kind == "large":
            write(conn, build_large(today, now), now)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="npm run seed --", description="Reset Accountable's data.")
    parser.add_argument("--empty", action="store_true", help="delete all data and load nothing")
    parser.add_argument("--yes", action="store_true", help="don't ask before emptying")
    parser.add_argument("--large", action="store_true", help="3,000 records of each kind (performance tests)")
    args = parser.parse_args(argv)
    if args.empty and args.large:
        parser.error("choose --empty or --large, not both")

    path = db_path()
    if args.empty and not args.yes:
        print(f"This deletes every organization, contact, deal and activity in {path}.")
        print("It can't be undone.")
        try:
            answer = input("Type yes to empty the database: ")
        except EOFError:
            answer = ""
        if answer.strip().lower() != "yes":
            print("Nothing was changed.")
            return 1

    engine = make_engine(path)
    kind = "empty" if args.empty else "large" if args.large else "sample"
    load(engine, kind)
    engine.dispose()
    messages = {
        "sample": "Loaded the sample data.",
        "empty": "Emptied the database. Accountable will start with no records.",
        "large": "Loaded 3,000 records of each kind.",
    }
    print(f"{messages[kind]} ({path})")
    print("If Accountable is open in the browser, refresh the page to see it.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
