// The pipeline board as pure functions (spec 4.3, PIPE-2 to PIPE-6), and the queue that saves moves one at a time.
//
// A Move says where a card should go: its new stage and the cards that should end up just above and below it.
// The board on screen is always `replay(confirmed, pending)`: the board as the server last confirmed it, with the
// moves still waiting to be saved applied on top. A failed move is simply dropped from `pending`, which rolls back
// exactly that move and nothing else.
import type { Deal } from "../api/types";
import { expectedRevenue } from "./format";
import { isOpen, OPEN_STAGES, STAGES, USUAL_PROBABILITY, type Stage } from "./stages";

export interface Move {
  dealId: number;
  toStage: Stage;
  /** The card that should be just above it, if any. */
  aboveId: number | null;
  /** The card that should be just below it, if any. */
  belowId: number | null;
}

export interface Neighbours {
  aboveId: number | null;
  belowId: number | null;
}

export interface Totals {
  count: number;
  value: number;
  expected: number;
}

/** The cards in one stage, top to bottom. */
export function columnOf(deals: Deal[], stage: Stage): Deal[] {
  return deals.filter((d) => d.stage === stage);
}

export function groupByStage(deals: Deal[]): Record<Stage, Deal[]> {
  const columns = Object.fromEntries(STAGES.map((s) => [s, [] as Deal[]])) as Record<Stage, Deal[]>;
  for (const deal of deals) columns[deal.stage].push(deal);
  return columns;
}

/** The deal as it will be after moving to `stage`, following the same rules as the server (spec 4.3). */
export function withStage(deal: Deal, stage: Stage, today: string): Deal {
  if (stage === deal.stage) return deal;
  const probability = USUAL_PROBABILITY[stage];
  const closeDate = stage === "won" || stage === "lost" ? today : deal.close_date;
  return {
    ...deal,
    stage,
    probability,
    close_date: closeDate,
    expected_revenue: expectedRevenue(deal.value, probability),
    late: isOpen(stage) && closeDate < today,
  };
}

/** The board after one move. A move for a deal that isn't on the board changes nothing. */
export function applyMove(deals: Deal[], move: Move, today: string): Deal[] {
  const deal = deals.find((d) => d.id === move.dealId);
  if (!deal) return deals;
  const columns = groupByStage(deals.filter((d) => d.id !== move.dealId));
  const target = columns[move.toStage];
  const above = move.aboveId === null ? -1 : target.findIndex((d) => d.id === move.aboveId);
  const below = move.belowId === null ? -1 : target.findIndex((d) => d.id === move.belowId);
  // The card above wins; then the card below; with neither still in the column, the card goes to the top.
  const index = above >= 0 ? above + 1 : below >= 0 ? below : 0;
  target.splice(index, 0, withStage(deal, move.toStage, today));
  return STAGES.flatMap((s) => columns[s]);
}

/** The confirmed board with the moves still waiting to be saved applied in order. */
export function replay(deals: Deal[], moves: readonly Move[], today: string): Deal[] {
  return moves.reduce((board, move) => applyMove(board, move, today), deals);
}

/** The cards just above and below a deal in its column: what the server is sent. */
export function neighboursOf(deals: Deal[], dealId: number): Neighbours {
  const deal = deals.find((d) => d.id === dealId);
  if (!deal) return { aboveId: null, belowId: null };
  const column = columnOf(deals, deal.stage);
  const index = column.findIndex((d) => d.id === dealId);
  return { aboveId: column[index - 1]?.id ?? null, belowId: column[index + 1]?.id ?? null };
}

/** A move that puts a deal at `index` in a column, counted without the deal itself. */
export function placeAt(deals: Deal[], dealId: number, stage: Stage, index: number): Move {
  const others = columnOf(deals, stage).filter((d) => d.id !== dealId);
  const at = Math.max(0, Math.min(index, others.length));
  return { dealId, toStage: stage, aboveId: others[at - 1]?.id ?? null, belowId: others[at]?.id ?? null };
}

/** "Move to stage" from the card's menu: the top of the other column, like a new deal. */
export function moveToStage(deals: Deal[], dealId: number, stage: Stage): Move {
  return placeAt(deals, dealId, stage, 0);
}

/** "Move up" (-1) or "Move down" (+1) within the column, or null at the top or bottom. */
export function moveBy(deals: Deal[], dealId: number, step: -1 | 1): Move | null {
  const deal = deals.find((d) => d.id === dealId);
  if (!deal) return null;
  const index = columnOf(deals, deal.stage).findIndex((d) => d.id === dealId);
  const count = columnOf(deals, deal.stage).length;
  const next = index + step;
  if (next < 0 || next >= count) return null;
  return placeAt(deals, dealId, deal.stage, next);
}

/** True when the move would leave the card where it already is. */
export function changesNothing(deals: Deal[], move: Move): boolean {
  const deal = deals.find((d) => d.id === move.dealId);
  if (!deal) return true;
  if (deal.stage !== move.toStage) return false;
  const now = neighboursOf(deals, move.dealId);
  const after = neighboursOf(applyMove(deals, move, ""), move.dealId);
  return now.aboveId === after.aboveId && now.belowId === after.belowId;
}

/** Where a deal sits: its stage, and its place counted from 1. */
export function placeOf(deals: Deal[], dealId: number): { stage: Stage; position: number; of: number } | null {
  const deal = deals.find((d) => d.id === dealId);
  if (!deal) return null;
  const column = columnOf(deals, deal.stage);
  return { stage: deal.stage, position: column.findIndex((d) => d.id === dealId) + 1, of: column.length };
}

export function totalsOf(deals: Deal[]): Totals {
  return deals.reduce(
    (sum, d) => ({ count: sum.count + 1, value: sum.value + d.value, expected: sum.expected + d.expected_revenue }),
    { count: 0, value: 0, expected: 0 },
  );
}

/** The four open stages' totals, and all open deals together (PIPE-5). */
export function openTotals(deals: Deal[]) {
  const open = deals.filter((d) => isOpen(d.stage));
  return {
    all: totalsOf(open),
    late: open.filter((d) => d.late).length,
    byStage: OPEN_STAGES.map((stage) => ({ stage, ...totalsOf(columnOf(open, stage)) })),
  };
}

/** Puts the server's copy of a saved deal into the board, keeping the board's order. */
export function mergeSaved(deals: Deal[], saved: Partial<Deal> & { id: number }): Deal[] {
  return deals.map((d) => (d.id === saved.id ? { ...d, ...pickBoardFields(saved) } : d));
}

function pickBoardFields(saved: Partial<Deal>): Partial<Deal> {
  const fields: (keyof Deal)[] = ["stage", "probability", "expected_revenue", "close_date", "late", "position", "furthest_stage", "value", "name"];
  return Object.fromEntries(fields.filter((f) => saved[f] !== undefined).map((f) => [f, saved[f]]));
}

export interface MoveQueueOptions {
  today: () => string;
  /** The board as the server last confirmed it. */
  confirmed: () => Deal[];
  /** Sends one move with the neighbours worked out from the confirmed board; resolves with the saved deal. */
  save: (move: Move, at: Neighbours) => Promise<Partial<Deal> & { id: number }>;
  /** The new confirmed board after a save. */
  saved: (deals: Deal[]) => void;
  /** The moves still waiting, including the one being sent. */
  changed: (pending: Move[]) => void;
  /** A move wasn't saved: it has been dropped, which puts the card back. */
  failed: (move: Move, deal: Deal | undefined, error: unknown) => void;
  /** Every move has been sent. */
  idle: () => void;
}

/**
 * Sends moves to the server one at a time, in order (plan, risk "Quick moves in a row"). Each move's neighbours are
 * worked out when it's sent, from the board with every earlier move saved or rolled back.
 */
export class MoveQueue {
  private queue: Move[] = [];
  private running = false;

  constructor(private readonly options: MoveQueueOptions) {}

  get pending(): Move[] {
    return [...this.queue];
  }

  get busy(): boolean {
    return this.running;
  }

  add(move: Move) {
    this.queue.push(move);
    this.options.changed(this.pending);
    void this.run();
  }

  private async run() {
    if (this.running) return;
    this.running = true;
    while (this.queue.length > 0) {
      const move = this.queue[0];
      const confirmed = this.options.confirmed();
      const deal = confirmed.find((d) => d.id === move.dealId);
      if (deal) {
        const at = neighboursOf(applyMove(confirmed, move, this.options.today()), move.dealId);
        try {
          const saved = await this.options.save(move, at);
          const placed = applyMove(this.options.confirmed(), { ...move, ...at }, this.options.today());
          this.options.saved(mergeSaved(placed, saved));
        } catch (error) {
          this.options.failed(move, deal, error);
        }
      }
      this.queue.shift();
      this.options.changed(this.pending);
    }
    this.running = false;
    this.options.idle();
  }
}
