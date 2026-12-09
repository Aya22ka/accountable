from sqlalchemy import select

from app.db import deals, events
from app.services import deals as deal_service

from .conftest import NOW, TODAY


def column(conn, stage):
    return [
        name
        for name in conn.execute(
            select(deals.c.name).where(deals.c.stage == stage).order_by(deals.c.position, deals.c.id)
        ).scalars()
    ]


def ids(conn, stage):
    return {
        name: deal_id
        for deal_id, name in conn.execute(select(deals.c.id, deals.c.name).where(deals.c.stage == stage))
    }


def move(conn, deal, stage, before=None, after=None):
    result = deal_service.move_deal(conn, deal["id"], stage, before, after, TODAY, NOW)
    conn.commit()
    return result


def make_column(make, stage, names):
    """Makes deals so the column reads `names` from top to bottom."""
    made = {}
    for name in reversed(names):  # new deals go to the top
        made[name] = make.deal(name, stage=stage)
    return made


def test_new_deals_go_to_the_top_of_their_column(make, conn):
    make.deal("First", stage="proposal")
    make.deal("Second", stage="proposal")
    make.deal("Third", stage="proposal")
    assert column(conn, "proposal") == ["Third", "Second", "First"]


def test_a_drop_between_two_cards_lands_between_them(make, conn):
    d = make_column(make, "qualified", ["A", "B", "C"])
    mover = make.deal("M", stage="new")
    move(conn, mover, "qualified", before=d["A"]["id"], after=d["B"]["id"])
    assert column(conn, "qualified") == ["A", "M", "B", "C"]


def test_a_drop_at_the_top_of_a_column(make, conn):
    d = make_column(make, "qualified", ["A", "B"])
    mover = make.deal("M", stage="new")
    move(conn, mover, "qualified", before=None, after=d["A"]["id"])
    assert column(conn, "qualified") == ["M", "A", "B"]


def test_a_drop_at_the_bottom_of_a_column(make, conn):
    d = make_column(make, "qualified", ["A", "B"])
    mover = make.deal("M", stage="new")
    move(conn, mover, "qualified", before=d["B"]["id"], after=None)
    assert column(conn, "qualified") == ["A", "B", "M"]


def test_a_drop_into_an_empty_column(make, conn):
    mover = make.deal("M", stage="new")
    moved = move(conn, mover, "negotiation")
    assert moved["stage"] == "negotiation"
    assert column(conn, "negotiation") == ["M"]
    assert column(conn, "new") == []


def test_moving_within_a_column_changes_only_the_order(make, conn):
    d = make_column(make, "proposal", ["A", "B", "C", "D"])
    before = conn.execute(select(deals).where(deals.c.id == d["A"]["id"])).mappings().one()
    move(conn, d["A"], "proposal", before=d["C"]["id"], after=d["D"]["id"])
    assert column(conn, "proposal") == ["B", "C", "A", "D"]
    move(conn, d["D"], "proposal", before=None, after=d["B"]["id"])
    assert column(conn, "proposal") == ["D", "B", "C", "A"]
    after = conn.execute(select(deals).where(deals.c.id == d["A"]["id"])).mappings().one()
    assert after["stage"] == before["stage"] and after["probability"] == before["probability"]
    assert conn.execute(select(events)).all() == []


def test_a_drop_with_only_the_card_above_lands_right_below_it(make, conn):
    d = make_column(make, "new", ["A", "B", "C"])
    mover = make.deal("M", stage="proposal")
    move(conn, mover, "new", before=d["A"]["id"], after=None)
    assert column(conn, "new") == ["A", "M", "B", "C"]


def test_neighbours_that_no_longer_exist_are_ignored(make, conn):
    d = make_column(make, "new", ["A", "B"])
    mover = make.deal("M", stage="proposal")
    move(conn, mover, "new", before=987654, after=d["B"]["id"])
    assert column(conn, "new") == ["A", "M", "B"]


def test_many_drops_in_the_same_place_renumber_the_column_and_keep_the_order(make, conn):
    d = make_column(make, "proposal", ["Top", "Bottom"])
    expected = ["Top", "Bottom"]
    upper = d["Top"]["id"]
    # Each new card goes right under the previous one, halving the gap above "Bottom" each time.
    for i in range(60):
        mover = make.deal(f"M{i:02}", stage="new")
        move(conn, mover, "proposal", before=upper, after=d["Bottom"]["id"])
        expected.insert(len(expected) - 1, f"M{i:02}")
        upper = mover["id"]
    assert column(conn, "proposal") == expected
    positions = conn.execute(
        select(deals.c.position).where(deals.c.stage == "proposal").order_by(deals.c.position)
    ).scalars().all()
    gaps = [b - a for a, b in zip(positions, positions[1:])]
    assert min(gaps) > deal_service.MIN_GAP
    assert len(set(positions)) == len(positions)


def test_pipeline_lists_open_deals_and_recent_closed_ones_in_board_order(make, conn):
    from datetime import date

    make.deal("Old win", stage="won")
    old = make.deal("Older win", stage="won")
    deal_service.update_deal(conn, old["id"], {"close_date": date(2026, 8, 1)}, TODAY, NOW)
    make_column(make, "new", ["N1", "N2"])
    make.deal("L1", stage="lost")
    board = deal_service.pipeline(conn, TODAY)
    assert [(d["stage"], d["name"]) for d in board["deals"]] == [
        ("new", "N1"),
        ("new", "N2"),
        ("won", "Old win"),
        ("lost", "L1"),
    ]
    assert board["closed_since"] == date(2026, 9, 10)
