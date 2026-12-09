import type { Deal } from "../api/types";
import {
  applyMove,
  changesNothing,
  columnOf,
  moveBy,
  MoveQueue,
  moveToStage,
  neighboursOf,
  openTotals,
  placeAt,
  replay,
  type Move,
  type Neighbours,
} from "./pipeline";
import type { Stage } from "./stages";

const TODAY = "2026-12-09";
let nextId = 1;

function deal(stage: Stage, overrides: Partial<Deal> = {}): Deal {
  const id = overrides.id ?? nextId++;
  const value = overrides.value ?? 10_000;
  const probability = overrides.probability ?? { new: 10, qualified: 25, proposal: 50, negotiation: 75, won: 100, lost: 0 }[stage];
  return {
    id,
    name: `Deal ${id}`,
    organization_id: null,
    organization_name: null,
    contact_id: null,
    contact_name: null,
    stage,
    value,
    probability,
    expected_revenue: Math.floor((value * probability + 50) / 100),
    close_date: "2027-01-15",
    position: id,
    furthest_stage: stage,
    late: false,
    last_activity_at: null,
    created_at: "",
    updated_at: "",
    ...overrides,
  };
}

/** A small board: New [1, 2, 3], Qualified [4, 5], Proposal [], Negotiation [6], Won [7], Lost [8]. */
function board(): Deal[] {
  return [
    deal("new", { id: 1 }),
    deal("new", { id: 2 }),
    deal("new", { id: 3, value: 30_000 }),
    deal("qualified", { id: 4 }),
    deal("qualified", { id: 5, probability: 40, expected_revenue: 4_000 }),
    deal("negotiation", { id: 6, close_date: "2026-12-01", late: true }),
    deal("won", { id: 7 }),
    deal("lost", { id: 8 }),
  ];
}

const ids = (deals: Deal[], stage: Stage) => columnOf(deals, stage).map((d) => d.id);

describe("applyMove", () => {
  it("moves a card to another column, between the cards it was dropped between", () => {
    const after = applyMove(board(), { dealId: 2, toStage: "qualified", aboveId: 4, belowId: 5 }, TODAY);
    expect(ids(after, "new")).toEqual([1, 3]);
    expect(ids(after, "qualified")).toEqual([4, 2, 5]);
  });

  it("takes the new stage's usual probability and recomputes expected revenue", () => {
    const after = applyMove(board(), { dealId: 3, toStage: "proposal", aboveId: null, belowId: null }, TODAY);
    const moved = after.find((d) => d.id === 3)!;
    expect(moved).toMatchObject({ stage: "proposal", probability: 50, expected_revenue: 15_000 });
  });

  it("keeps a hand-set probability when the card only changes place in its column", () => {
    const after = applyMove(board(), { dealId: 5, toStage: "qualified", aboveId: null, belowId: 4 }, TODAY);
    expect(ids(after, "qualified")).toEqual([5, 4]);
    expect(after.find((d) => d.id === 5)).toMatchObject({ probability: 40, expected_revenue: 4_000 });
  });

  it("sets the close date to today on Won or Lost, and a late deal is no longer late", () => {
    const after = applyMove(board(), { dealId: 6, toStage: "won", aboveId: null, belowId: 7 }, TODAY);
    expect(after.find((d) => d.id === 6)).toMatchObject({ stage: "won", probability: 100, close_date: TODAY, late: false });
    expect(ids(after, "won")).toEqual([6, 7]);
  });

  it("works out lateness when a card moves back to an open stage", () => {
    const start = [deal("lost", { id: 20, close_date: "2026-11-01" })];
    const after = applyMove(start, { dealId: 20, toStage: "new", aboveId: null, belowId: null }, TODAY);
    expect(after[0]).toMatchObject({ stage: "new", probability: 10, late: true });
  });

  it("drops at the top, at the bottom and into an empty column", () => {
    expect(ids(applyMove(board(), { dealId: 3, toStage: "new", aboveId: null, belowId: 1 }, TODAY), "new")).toEqual([3, 1, 2]);
    expect(ids(applyMove(board(), { dealId: 1, toStage: "new", aboveId: 3, belowId: null }, TODAY), "new")).toEqual([2, 3, 1]);
    expect(ids(applyMove(board(), { dealId: 1, toStage: "proposal", aboveId: null, belowId: null }, TODAY), "proposal")).toEqual([1]);
  });

  it("leaves the board alone for a deal that isn't on it", () => {
    const start = board();
    expect(applyMove(start, { dealId: 99, toStage: "new", aboveId: null, belowId: null }, TODAY)).toBe(start);
  });
});

describe("totals", () => {
  it("board and column totals and expected revenue follow a move", () => {
    const before = openTotals(board());
    expect(before.all).toEqual({ count: 6, value: 80_000, expected: 1_000 * 2 + 3_000 + 2_500 + 4_000 + 7_500 });
    expect(before.late).toBe(1);

    const after = openTotals(applyMove(board(), { dealId: 3, toStage: "proposal", aboveId: null, belowId: null }, TODAY));
    const byStage = Object.fromEntries(after.byStage.map((s) => [s.stage, s]));
    expect(byStage.new).toEqual({ stage: "new", count: 2, value: 20_000, expected: 2_000 });
    expect(byStage.proposal).toEqual({ stage: "proposal", count: 1, value: 30_000, expected: 15_000 });
    expect(after.all.expected).toBe(before.all.expected - 3_000 + 15_000);

    const won = openTotals(applyMove(board(), { dealId: 6, toStage: "won", aboveId: null, belowId: null }, TODAY));
    expect(won.all.count).toBe(5);
    expect(won.late).toBe(0);
  });
});

describe("the neighbours sent to the server", () => {
  const sent = (move: Move) => neighboursOf(applyMove(board(), move, TODAY), move.dealId);

  it("for each kind of drop", () => {
    expect(sent(placeAt(board(), 2, "qualified", 1))).toEqual({ aboveId: 4, belowId: 5 }); // between two cards
    expect(sent(placeAt(board(), 2, "qualified", 0))).toEqual({ aboveId: null, belowId: 4 }); // top of a column
    expect(sent(placeAt(board(), 2, "qualified", 2))).toEqual({ aboveId: 5, belowId: null }); // bottom
    expect(sent(placeAt(board(), 2, "proposal", 0))).toEqual({ aboveId: null, belowId: null }); // empty column
    expect(sent(placeAt(board(), 1, "new", 2))).toEqual({ aboveId: 3, belowId: null }); // lower in its own column
    expect(sent(placeAt(board(), 3, "new", 0))).toEqual({ aboveId: null, belowId: 1 }); // higher in its own column
  });

  it("for the card's menu", () => {
    expect(moveToStage(board(), 1, "qualified")).toEqual({ dealId: 1, toStage: "qualified", aboveId: null, belowId: 4 });
    expect(moveBy(board(), 2, -1)).toEqual({ dealId: 2, toStage: "new", aboveId: null, belowId: 1 });
    expect(moveBy(board(), 2, 1)).toEqual({ dealId: 2, toStage: "new", aboveId: 3, belowId: null });
    expect(moveBy(board(), 1, -1)).toBeNull();
    expect(moveBy(board(), 3, 1)).toBeNull();
  });

  it("notices a drop back where the card started", () => {
    expect(changesNothing(board(), { dealId: 2, toStage: "new", aboveId: 1, belowId: 3 })).toBe(true);
    expect(changesNothing(board(), { dealId: 2, toStage: "new", aboveId: 3, belowId: null })).toBe(false);
    expect(changesNothing(board(), { dealId: 2, toStage: "qualified", aboveId: null, belowId: null })).toBe(false);
  });
});

describe("rollback", () => {
  it("dropping a pending move restores the board exactly", () => {
    const confirmed = board();
    const move: Move = { dealId: 6, toStage: "won", aboveId: null, belowId: 7 };
    const shown = replay(confirmed, [move], TODAY);
    expect(shown).not.toEqual(confirmed);
    expect(replay(confirmed, [], TODAY)).toEqual(board());
  });
});

describe("MoveQueue", () => {
  /** A queue over a fake server whose saves resolve or reject when the test says so. */
  function setup() {
    let confirmed = board();
    let pending: Move[] = [];
    const calls: { move: Move; at: Neighbours; resolve: () => void; reject: (e: Error) => void }[] = [];
    const failures: number[] = [];
    let idle = 0;
    const queue = new MoveQueue({
      today: () => TODAY,
      confirmed: () => confirmed,
      save: (move, at) =>
        new Promise((resolve, reject) => {
          calls.push({ move, at, resolve: () => resolve({ id: move.dealId }), reject });
        }),
      saved: (deals) => {
        confirmed = deals;
      },
      changed: (moves) => {
        pending = moves;
      },
      failed: (move) => failures.push(move.dealId),
      idle: () => idle++,
    });
    const shown = () => replay(confirmed, pending, TODAY);
    const flush = () => new Promise((r) => setTimeout(r, 0));
    return { queue, calls, failures, shown, flush, get confirmed() { return confirmed; }, get idle() { return idle; } };
  }

  it("sends one move at a time, in order", async () => {
    const t = setup();
    t.queue.add({ dealId: 1, toStage: "proposal", aboveId: null, belowId: null });
    t.queue.add({ dealId: 2, toStage: "proposal", aboveId: 1, belowId: null });
    expect(t.calls).toHaveLength(1);
    expect(ids(t.shown(), "proposal")).toEqual([1, 2]);
    t.calls[0].resolve();
    await t.flush();
    expect(t.calls).toHaveLength(2);
    expect(t.calls[1].at).toEqual({ aboveId: 1, belowId: null });
    t.calls[1].resolve();
    await t.flush();
    expect(ids(t.confirmed, "proposal")).toEqual([1, 2]);
    expect(t.idle).toBe(1);
  });

  it("a failed first move rolls back only itself, and the second is sent from the corrected board", async () => {
    const t = setup();
    // 1 to the top of Proposal, then 2 just below it.
    t.queue.add({ dealId: 1, toStage: "proposal", aboveId: null, belowId: null });
    t.queue.add({ dealId: 2, toStage: "proposal", aboveId: 1, belowId: null });
    expect(ids(t.shown(), "proposal")).toEqual([1, 2]);

    t.calls[0].reject(new Error("rejected"));
    await t.flush();
    expect(t.failures).toEqual([1]);
    // 1 is back at the top of New; 2 is still shown in Proposal, now on its own.
    expect(ids(t.shown(), "new")).toEqual([1, 3]);
    expect(ids(t.shown(), "proposal")).toEqual([2]);
    expect(t.calls[1].move.dealId).toBe(2);
    expect(t.calls[1].at).toEqual({ aboveId: null, belowId: null });

    t.calls[1].resolve();
    await t.flush();
    expect(ids(t.confirmed, "new")).toEqual([1, 3]);
    expect(ids(t.confirmed, "proposal")).toEqual([2]);
  });

  it("a failed move on its own puts the board back exactly as it was", async () => {
    const t = setup();
    t.queue.add({ dealId: 6, toStage: "won", aboveId: null, belowId: 7 });
    t.calls[0].reject(new Error("rejected"));
    await t.flush();
    expect(t.shown()).toEqual(board());
  });
});
