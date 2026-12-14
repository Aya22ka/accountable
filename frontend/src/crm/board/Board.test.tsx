import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useParams } from "react-router";
import { Toaster } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { META, mockApi, renderApp, user } from "../../test-utils";
import { useDeals, useMoveDeal, type Deal, type Stage } from "../queries";
import { Board } from "./Board";

const TODAY = "2026-11-01";

// The layout the fake browser below gives the board, in pixels.
const COLUMN_PITCH = 200;
const CARD_WIDTH = 192;
const LIST_TOP = 150;
const LIST_PADDING = 8;
const CARD_HEIGHT = 92;
const CARD_PITCH = 100;

function deal(id: number, stage: Stage, extra: Partial<Deal> = {}): Deal {
  return {
    id,
    name: `Deal ${id}`,
    organization_id: 1,
    organization_name: "Harbor & Pine",
    main_contact_id: 11,
    main_contact_name: "Sam Carter",
    stage,
    value: 1000 * id,
    probability: 20,
    expected_revenue: 200 * id,
    close_date: "2026-12-18",
    position: id,
    ...extra,
  };
}

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) };
}

/** A card's place among the cards of its column, counting one being dragged, which keeps its room. */
function placeOf(card: HTMLElement): number {
  const column = card.closest("section");
  return column ? [...column.querySelectorAll("[data-deal-id]")].indexOf(card) : 0;
}

function columnOf(element: Element): number {
  const column = element.closest("section");
  return column ? [...document.querySelectorAll("section")].indexOf(column) : -1;
}

function fixedAncestor(element: Element): HTMLElement | null {
  for (let node: Element | null = element; node; node = node.parentElement) {
    if (node instanceof HTMLElement && node.style.position === "fixed") return node;
  }
  return null;
}

/**
 * jsdom has no layout, so this lays the board out the way a browser would: six
 * columns side by side, each a list of cards stacked from the top. The card that
 * follows the pointer sits where its fixed position puts it.
 */
function fakeLayout() {
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
    return this.dataset.dealId ? LIST_PADDING + placeOf(this) * CARD_PITCH : 0;
  });
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.dataset.dealId ? CARD_HEIGHT : 0;
  });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const fixed = fixedAncestor(this);
    if (fixed) {
      const { left, top, width, height } = fixed.style;
      return rect(parseFloat(left), parseFloat(top), parseFloat(width), parseFloat(height));
    }
    const column = columnOf(this);
    if (column === -1) return rect(0, 0, 0, 0);
    const left = column * COLUMN_PITCH;
    if (this instanceof HTMLElement && this.dataset.dealId) {
      return rect(left, LIST_TOP + LIST_PADDING + placeOf(this) * CARD_PITCH, CARD_WIDTH, CARD_HEIGHT);
    }
    return rect(left, LIST_TOP, CARD_WIDTH, 600);
  });
}

beforeEach(fakeLayout);

function column(name: string) {
  return within(screen.getByRole("region", { name }));
}

function cardsIn(name: string): string[] {
  return column(name)
    .queryAllByTestId("deal-card")
    .map((card) => card.dataset.deal ?? "");
}

function card(name: string): HTMLElement {
  return screen.getByRole("link", { name: new RegExp(`\\b${name}\\b`) });
}

function DealPage() {
  return <p>Deal page {useParams().id}</p>;
}

function show(deals: Deal[]) {
  const onMove = vi.fn();
  const onAdd = vi.fn();
  const board = (items: Deal[]) => (
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<Board deals={items} today={TODAY} onMove={onMove} onAdd={onAdd} />} />
        <Route path="/deals/:id" element={<DealPage />} />
      </Routes>
    </MemoryRouter>
  );
  const view = render(board(deals));
  return { onMove, onAdd, update: (items: Deal[]) => view.rerender(board(items)) };
}

/** The keyboard sensor starts listening for arrows a tick after the pick-up. */
async function pickUp(name: string) {
  card(name).focus();
  await user().keyboard("[Space]");
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
}

async function press(...codes: string[]) {
  for (const code of codes) await user().keyboard(`[${code}]`);
}

/** A lifted card follows the pointer as a copy of itself. */
function lifted(name: string) {
  return screen.getAllByText(name).length > 1;
}

const BOARD = [deal(1, "new"), deal(2, "new"), deal(3, "new"), deal(4, "qualified"), deal(5, "won")];

describe("a card", () => {
  it("shows the deal's value, name, organization, main contact, probability and close date", () => {
    show([deal(1, "new", { value: 48000, probability: 40, close_date: "2026-12-18" })]);
    const shown = within(card("Deal 1"));
    for (const text of ["$48,000", "Deal 1", "Harbor & Pine", "Sam Carter", "40%", "Dec 18, 2026"]) {
      expect(shown.getByText(text)).toBeTruthy();
    }
  });

  it("says None where there's no organization or contact", () => {
    show([deal(1, "new", { organization_name: null, main_contact_name: null })]);
    const shown = card("Deal 1");
    expect(within(shown).getAllByText("None")).toHaveLength(2);
    expect(shown.getAttribute("title")).toBe("Deal 1, no organization");
  });

  it("is marked Late when it's open past its close date", () => {
    show([deal(1, "new", { close_date: "2026-10-01" }), deal(2, "won", { close_date: "2026-10-01" })]);
    expect(within(card("Deal 1")).getByText("Late")).toBeTruthy();
    expect(within(card("Deal 2")).queryByText("Late")).toBeNull();
  });

  it("opens the deal when clicked", async () => {
    show(BOARD);
    await user().click(card("Deal 2"));
    expect(screen.getByText("Deal page 2")).toBeTruthy();
  });

  it("opens the deal with Enter rather than picking it up", async () => {
    const { onMove } = show(BOARD);
    card("Deal 2").focus();
    await press("Enter");
    expect(screen.getByText("Deal page 2")).toBeTruthy();
    expect(onMove).not.toHaveBeenCalled();
  });
});

describe("the columns", () => {
  it("are the stages in order", () => {
    show(BOARD);
    const names = screen.getAllByRole("region").map((region) => region.getAttribute("aria-label"));
    expect(names).toEqual(["New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"]);
  });

  it("hold their deals in order", () => {
    show([deal(1, "new", { position: 2 }), deal(2, "new", { position: 1 }), deal(3, "lost")]);
    expect(cardsIn("New")).toEqual(["Deal 2", "Deal 1"]);
    expect(cardsIn("Lost")).toEqual(["Deal 3"]);
  });

  it("show the count, value and expected revenue of an open stage", () => {
    show(BOARD);
    expect(column("New").getByTestId("column-count").textContent).toBe("3");
    expect(column("New").getByTestId("column-value").textContent).toBe("$6,000");
    expect(column("New").getByText("Expected $1,200")).toBeTruthy();
  });

  it("show no expected revenue for Won or Lost", () => {
    show(BOARD);
    expect(column("Won").getByTestId("column-value").textContent).toBe("$5,000");
    expect(column("Won").queryByText(/Expected/)).toBeNull();
    expect(column("Lost").getByTestId("column-count").textContent).toBe("0");
  });

  it("each have an Add deal button for their stage", async () => {
    const { onAdd } = show(BOARD);
    await user().click(screen.getByRole("button", { name: "Add deal to Proposal" }));
    expect(onAdd).toHaveBeenCalledWith("proposal");
  });
});

describe("moving a card with the keyboard", () => {
  it("tells a screen reader how", () => {
    show(BOARD);
    const instructions = document.getElementById(card("Deal 1").getAttribute("aria-describedby") ?? "");
    expect(instructions?.textContent).toContain("Press Space to pick up a deal");
  });

  it("lifts the card and shows where it will land", async () => {
    show(BOARD);
    await pickUp("Deal 1");
    expect(lifted("Deal 1")).toBe(true);
    await press("ArrowDown");
    expect(column("New").getByTestId("drop-gap")).toBeTruthy();
    expect(column("Qualified").queryByTestId("drop-gap")).toBeNull();
  });

  it("shows where it will land in the next column as soon as it moves across", async () => {
    show(BOARD);
    await pickUp("Deal 1");
    await press("ArrowRight");
    expect(column("Qualified").getByTestId("drop-gap")).toBeTruthy();
    expect(column("New").queryByTestId("drop-gap")).toBeNull();
  });

  it("moves it to the next column", async () => {
    const { onMove } = show(BOARD);
    await pickUp("Deal 1");
    await press("ArrowRight", "Space");
    expect(onMove).toHaveBeenCalledWith({ dealId: 1, stage: "qualified", beforeDealId: null });
  });

  it("moves it back a column", async () => {
    const { onMove } = show(BOARD);
    await pickUp("Deal 4");
    await press("ArrowLeft", "Space");
    expect(onMove).toHaveBeenCalledWith({ dealId: 4, stage: "new", beforeDealId: 2 });
  });

  it("moves it down one place at a time", async () => {
    const { onMove } = show(BOARD);
    await pickUp("Deal 1");
    await press("ArrowDown", "Space");
    expect(onMove).toHaveBeenLastCalledWith({ dealId: 1, stage: "new", beforeDealId: 3 });
  });

  it("moves it to the bottom of its column", async () => {
    const { onMove } = show(BOARD);
    await pickUp("Deal 1");
    await press("ArrowDown", "ArrowDown", "ArrowDown", "Space");
    expect(onMove).toHaveBeenCalledWith({ dealId: 1, stage: "new", beforeDealId: null });
  });

  it("moves it up to the top of its column", async () => {
    const { onMove } = show(BOARD);
    await pickUp("Deal 3");
    await press("ArrowUp", "ArrowUp", "ArrowUp", "Space");
    expect(onMove).toHaveBeenCalledWith({ dealId: 3, stage: "new", beforeDealId: 1 });
  });

  it("moves it across and then up, to a place in the other column", async () => {
    const { onMove } = show(BOARD);
    await pickUp("Deal 2");
    await press("ArrowRight", "ArrowUp", "Space");
    expect(onMove).toHaveBeenCalledWith({ dealId: 2, stage: "qualified", beforeDealId: 4 });
  });

  it("moves it into an empty column", async () => {
    const { onMove } = show(BOARD);
    await pickUp("Deal 5");
    await press("ArrowRight", "ArrowDown", "Space");
    expect(onMove).toHaveBeenCalledWith({ dealId: 5, stage: "lost", beforeDealId: null });
  });

  it("ignores other keys while a card is lifted", async () => {
    const { onMove } = show(BOARD);
    await pickUp("Deal 1");
    await press("KeyA", "ArrowRight", "Space");
    expect(onMove).toHaveBeenCalledWith({ dealId: 1, stage: "qualified", beforeDealId: null });
  });

  it("does nothing when the card is put back where it was", async () => {
    const { onMove } = show(BOARD);
    await pickUp("Deal 2");
    await press("Space");
    expect(onMove).not.toHaveBeenCalled();
    expect(lifted("Deal 2")).toBe(false);
  });

  it("puts the card back with Escape", async () => {
    const { onMove } = show(BOARD);
    await pickUp("Deal 1");
    await press("ArrowRight", "Escape");
    expect(onMove).not.toHaveBeenCalled();
    expect(lifted("Deal 1")).toBe(false);
    expect(screen.queryByTestId("drop-gap")).toBeNull();
  });
});

describe("after a drop", () => {
  it("keeps the gap open until the new order arrives", async () => {
    const { update } = show(BOARD);
    await pickUp("Deal 1");
    await press("ArrowDown", "ArrowDown", "Space");
    expect(column("New").getByTestId("drop-gap")).toBeTruthy();

    update([deal(1, "new", { position: 9 }), ...BOARD.slice(1)]);
    expect(screen.queryByTestId("drop-gap")).toBeNull();
    expect(cardsIn("New")).toEqual(["Deal 2", "Deal 3", "Deal 1"]);
  });

  it("closes the gap anyway if the new order is slow to arrive", async () => {
    show(BOARD);
    await pickUp("Deal 1");
    await press("ArrowDown", "Space");
    expect(screen.getByTestId("drop-gap")).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId("drop-gap")).toBeNull());
  });

  it("lets another card be picked up straight away", async () => {
    const { onMove } = show(BOARD);
    await pickUp("Deal 1");
    await press("ArrowRight", "Space");
    await pickUp("Deal 3");
    expect(screen.queryByTestId("drop-gap")).toBeNull();
    await press("ArrowRight", "Space");
    expect(onMove).toHaveBeenLastCalledWith({ dealId: 3, stage: "qualified", beforeDealId: null });
  });
});

describe("dragging a card with the pointer", () => {
  function drag(target: HTMLElement, moves: { x: number; y: number }[]) {
    const start = target.getBoundingClientRect();
    const from = { clientX: start.left + 20, clientY: start.top + 20 };
    fireEvent.pointerDown(target, { ...from, isPrimary: true, button: 0 });
    for (const { x, y } of moves) {
      fireEvent.pointerMove(document, { clientX: from.clientX + x, clientY: from.clientY + y, isPrimary: true });
    }
    fireEvent.pointerUp(document, { isPrimary: true });
  }

  it("moves it to the column it's dropped on", () => {
    const { onMove } = show(BOARD);
    drag(card("Deal 1"), [
      { x: 10, y: 0 },
      { x: 2 * COLUMN_PITCH, y: 0 },
    ]);
    expect(onMove).toHaveBeenCalledWith({ dealId: 1, stage: "proposal", beforeDealId: null });
  });

  it("drops it between two cards", () => {
    const { onMove } = show(BOARD);
    drag(card("Deal 4"), [
      { x: -10, y: 0 },
      { x: -COLUMN_PITCH, y: CARD_PITCH + 10 },
    ]);
    expect(onMove).toHaveBeenCalledWith({ dealId: 4, stage: "new", beforeDealId: 3 });
  });

  it("doesn't start a drag for a small slip, so a click still opens the deal", () => {
    const { onMove } = show(BOARD);
    drag(card("Deal 1"), [{ x: 3, y: 0 }]);
    expect(onMove).not.toHaveBeenCalled();
    expect(lifted("Deal 1")).toBe(false);
  });

  it("doesn't start a drag from outside a card", () => {
    const { onMove } = show(BOARD);
    drag(column("New").getByText("New"), [
      { x: 10, y: 0 },
      { x: COLUMN_PITCH, y: 0 },
    ]);
    expect(onMove).not.toHaveBeenCalled();
  });
});

describe("a move on a board that saves", () => {
  const FAILED = { status: 500, body: { detail: "Something went wrong." } };

  function LiveBoard() {
    const deals = useDeals();
    const move = useMoveDeal();
    return (
      <>
        {deals.data && <Board deals={deals.data} today={TODAY} onMove={move.mutate} onAdd={() => undefined} />}
        <Toaster />
      </>
    );
  }

  /** The move's reply waits until the test lets it go. */
  function heldReply() {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const fetched = globalThis.fetch;
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      if (init?.method === "POST") await held;
      return fetched(url, init);
    }) as typeof fetch;
    return release;
  }

  it("shows the new figures before the server replies", async () => {
    const moved = deal(1, "qualified", { position: 9 });
    mockApi({
      "GET /meta": META,
      "GET /deals": BOARD,
      "POST /deals/1/move": { deal: moved, changes: { close_date: null, new_customer: null } },
    });
    const release = heldReply();
    renderApp(<LiveBoard />);
    await screen.findByText("Deal 1");

    await pickUp("Deal 1");
    await press("ArrowRight", "Space");

    expect(cardsIn("Qualified")).toEqual(["Deal 4", "Deal 1"]);
    expect(column("New").getByTestId("column-count").textContent).toBe("2");
    expect(column("Qualified").getByTestId("column-value").textContent).toBe("$5,000");
    release();
  });

  it("puts the card back and says so if the save fails", async () => {
    mockApi({ "GET /meta": META, "GET /deals": BOARD, "POST /deals/1/move": () => FAILED });
    renderApp(<LiveBoard />);
    await screen.findByText("Deal 1");

    await pickUp("Deal 1");
    await press("ArrowRight", "Space");

    expect(await screen.findByText("Couldn't move that deal, so it's back where it was.")).toBeTruthy();
    expect(cardsIn("New")).toEqual(["Deal 1", "Deal 2", "Deal 3"]);
    expect(cardsIn("Qualified")).toEqual(["Deal 4"]);
  });

  it("says what else changed after a drop on Won", async () => {
    const won = deal(4, "won", { probability: 100, close_date: TODAY, position: 9 });
    let saved = BOARD;
    mockApi({
      "GET /meta": META,
      "GET /deals": () => ({ body: saved }),
      "POST /deals/4/move": () => {
        saved = BOARD.map((item) => (item.id === 4 ? won : item));
        return { body: { deal: won, changes: { close_date: TODAY, new_customer: "Sam Carter" } } };
      },
    });
    renderApp(<LiveBoard />);
    await screen.findByText("Deal 4");

    await pickUp("Deal 4");
    await press("ArrowRight", "ArrowRight", "ArrowRight", "Space");

    expect(
      await screen.findByText("Marked as Won. Close date set to today. Sam Carter is now a customer."),
    ).toBeTruthy();
    expect(cardsIn("Won")).toEqual(["Deal 5", "Deal 4"]);
  });
});
