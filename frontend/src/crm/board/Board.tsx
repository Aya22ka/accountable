import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useSensor,
  useSensors,
  type ClientRect,
  type CollisionDetection,
  type DragEndEvent,
  type DragMoveEvent,
  type DragOverEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";

import { STAGES, columns as toColumns, type Move } from "../deals";
import type { Deal, Stage } from "../queries";
import { CardEventsContext, type CardEvents } from "./cardEvents";
import { Column } from "./Column";
import { DealCardLifted } from "./DealCard";

const CARD_GAP = 8;
const SETTLE_LIMIT_MS = 200;
const NO_DEAL = "no-deal";

// Enter stays free to open the deal, because dnd-kit would otherwise pick up on it.
const KEYBOARD_CODES = { start: ["Space"], cancel: ["Escape"], end: ["Space"] };

/** Which way each arrow key moves a card, one column across or one place along. */
const ACROSS = new Map<string, 1 | -1>([
  ["ArrowLeft", -1],
  ["ArrowRight", 1],
]);
const ALONG = new Map<string, 1 | -1>([
  ["ArrowUp", -1],
  ["ArrowDown", 1],
]);

/**
 * The column under the card, going by left and right only. A column's droppable
 * is as tall as all its cards, so distances that include height would favor
 * short columns over the long one the card is actually above.
 */
const columnUnderCard: CollisionDetection = ({ collisionRect, droppableRects, droppableContainers }) => {
  const middle = collisionRect.left + collisionRect.width / 2;
  let closest: (typeof droppableContainers)[number] | null = null;
  let closestDistance = Infinity;
  for (const container of droppableContainers) {
    const rect = droppableRects.get(container.id);
    if (!rect) continue;
    const distance = Math.abs(rect.left + rect.width / 2 - middle);
    if (distance < closestDistance) {
      closest = container;
      closestDistance = distance;
    }
  }
  return closest ? [{ id: closest.id, data: { droppableContainer: closest, value: closestDistance } }] : [];
};

/** Up and down only: nothing on the board scrolls sideways. */
const AUTO_SCROLL = { threshold: { x: 0, y: 0.2 }, acceleration: 14 };

type Point = { x: number; y: number };
type Slot = { id: number; top: number; height: number };
type Drop = { stage: Stage; beforeId: number | null; place: number };

/**
 * Measures once per column per drag, so moving the pointer never touches layout.
 * Offsets ignore transforms, so cards that have slid aside still measure where
 * they really are.
 */
function measureColumn(list: HTMLDivElement, skipId: number): Slot[] {
  const slots: Slot[] = [];
  for (const card of list.querySelectorAll<HTMLElement>("[data-deal-id]")) {
    const id = Number(card.dataset.dealId);
    if (id !== skipId) slots.push({ id, top: card.offsetTop, height: card.offsetHeight });
  }
  return slots;
}

/** A column's slots, measured on first use in each drag. */
function slotsOf(measured: Map<Stage, Slot[]>, stage: Stage, list: HTMLDivElement, skipId: number): Slot[] {
  let slots = measured.get(stage);
  if (!slots) {
    slots = measureColumn(list, skipId);
    measured.set(stage, slots);
  }
  return slots;
}

/** How far down the list's content the middle of this rectangle is. */
function heightInList(rect: ClientRect, list: HTMLDivElement): number {
  return rect.top + rect.height / 2 - list.getBoundingClientRect().top + list.scrollTop;
}

/** The card after this one in its column, or null if it's the last. */
function nextDealId(column: Deal[], dealId: number): number | null {
  return column[column.findIndex((deal) => deal.id === dealId) + 1]?.id ?? null;
}

/** A height in the column that drops a card at this place, well clear of any tie. */
function heightOfPlace(slots: Slot[], place: number): number {
  const middle = (slot: Slot) => slot.top + slot.height / 2;
  if (slots.length === 0) return 0;
  if (place <= 0) return slots[0].top;
  if (place >= slots.length) return slots[slots.length - 1].top + slots[slots.length - 1].height;
  return (middle(slots[place - 1]) + middle(slots[place])) / 2;
}

/** The first card whose middle is below y: the moved card goes just above it. */
function dropPoint(slots: Slot[], y: number): { beforeId: number | null; place: number } {
  let low = 0;
  let high = slots.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (slots[middle].top + slots[middle].height / 2 > y) high = middle;
    else low = middle + 1;
  }
  return { beforeId: slots[low]?.id ?? null, place: low };
}

type BoardState = {
  columns: Record<Stage, Deal[]>;
  drop: Drop | null;
  lists: Map<Stage, HTMLDivElement>;
  slots: Map<Stage, Slot[]>;
};

/**
 * Up and down step between the places in a column, rather than by a fixed
 * distance, so one press always moves one place, however long the column is.
 */
function stepAlong(
  direction: 1 | -1,
  dealId: number,
  { columns, drop, lists, slots }: BoardState,
  collisionRect: ClientRect,
  { x, y }: Point,
): Point | undefined {
  const start = STAGES.find((stage) => columns[stage].some((deal) => deal.id === dealId));
  const stage = drop?.stage ?? start;
  const list = stage ? lists.get(stage) : undefined;
  if (!stage || !list) return undefined;

  const measured = slotsOf(slots, stage, list, dealId);
  const beforeId = drop ? drop.beforeId : nextDealId(columns[stage], dealId);
  const place = beforeId === null ? measured.length : measured.findIndex((slot) => slot.id === beforeId);
  const target = Math.max(0, Math.min(measured.length, place + direction));
  return { x, y: y + heightOfPlace(measured, target) - heightInList(collisionRect, list) };
}

type ColumnsProps = {
  columns: Record<Stage, Deal[]>;
  today: string;
  draggingId: number | null;
  draggingStage: Stage | null;
  landedId: number | null;
  landedStage: Stage | null;
  drop: Drop | null;
  step: number;
  onAdd: (stage: Stage) => void;
  listRef: (stage: Stage, element: HTMLDivElement | null) => void;
};

/** Sits inside DndContext, because useDraggable needs the sensors it provides. */
function Columns({
  columns,
  today,
  draggingId,
  draggingStage,
  landedId,
  landedStage,
  drop,
  step,
  onAdd,
  listRef,
}: ColumnsProps) {
  // One draggable for the whole board, pointed at a card as it's picked up. A hook
  // per card would make every card re-render each time the drag crosses a column,
  // which took 160ms at 500 deals.
  const [armedId, setArmedId] = useState<number | null>(null);
  const { listeners, setNodeRef } = useDraggable({ id: armedId ?? NO_DEAL, disabled: armedId === null });
  // Arming commits a render, layout effects included, inside flushSync, so the
  // event that armed a card can go on to use that card's listeners.
  const listenersRef = useRef(listeners);
  useLayoutEffect(() => {
    listenersRef.current = listeners;
  });

  const cardEvents = useMemo<CardEvents>(() => {
    function arm(card: HTMLElement) {
      flushSync(() => setArmedId(Number(card.dataset.dealId)));
      setNodeRef(card);
    }
    return {
      onPointerDown: (event) => {
        arm(event.currentTarget);
        listenersRef.current?.onPointerDown?.(event);
      },
      onKeyDown: (event) => {
        if (!KEYBOARD_CODES.start.includes(event.code)) return;
        arm(event.currentTarget);
        listenersRef.current?.onKeyDown?.(event);
      },
    };
  }, [setNodeRef]);

  return (
    <CardEventsContext value={cardEvents}>
      <div
        data-dragging={draggingId !== null}
        className="grid min-h-0 flex-1 grid-cols-[repeat(6,minmax(0,1fr))] gap-2 px-5 pb-4"
      >
        {STAGES.map((stage) => (
          <Column
            key={stage}
            stage={stage}
            deals={columns[stage]}
            today={today}
            draggingId={draggingStage === stage ? draggingId : null}
            landedId={landedStage === stage ? landedId : null}
            place={drop?.stage === stage ? drop.place : null}
            step={draggingStage === stage || drop?.stage === stage ? step : 0}
            onAdd={onAdd}
            listRef={listRef}
          />
        ))}
      </div>
    </CardEventsContext>
  );
}

type Props = {
  deals: Deal[];
  today: string;
  onMove: (move: Move) => void;
  onAdd: (stage: Stage) => void;
};

export function Board({ deals, today, onMove, onAdd }: Props) {
  const columns = useMemo(() => toColumns(deals), [deals]);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [landedId, setLandedId] = useState<number | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const [step, setStep] = useState(0);

  const dropRef = useRef<Drop | null>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lists = useRef(new Map<Stage, HTMLDivElement>());
  const slots = useRef(new Map<Stage, Slot[]>());

  const listRef = useCallback((stage: Stage, element: HTMLDivElement | null) => {
    if (element) lists.current.set(stage, element);
    else lists.current.delete(stage);
  }, []);

  const columnsRef = useRef(columns);
  useLayoutEffect(() => {
    columnsRef.current = columns;
  });

  /** Left and right step one column across, staying at the same height. Up and down step along it. */
  const stepByPlace = useCallback<KeyboardCoordinateGetter>((event, { active, currentCoordinates, context }) => {
    const { collisionRect } = context;
    if (!collisionRect) return undefined;

    const across = ACROSS.get(event.code);
    if (across) {
      event.preventDefault();
      return { x: currentCoordinates.x + across * (collisionRect.width + CARD_GAP), y: currentCoordinates.y };
    }
    const along = ALONG.get(event.code);
    if (!along) return undefined;
    event.preventDefault();

    const board = { columns: columnsRef.current, drop: dropRef.current, lists: lists.current, slots: slots.current };
    return stepAlong(along, active as number, board, collisionRect, currentCoordinates);
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    // Smooth scrolling would still be moving when the next arrow press measures the column.
    useSensor(KeyboardSensor, {
      coordinateGetter: stepByPlace,
      keyboardCodes: KEYBOARD_CODES,
      scrollBehavior: "auto",
    }),
  );

  function setDropState(next: Drop | null) {
    const current = dropRef.current;
    if (current?.stage === next?.stage && current?.beforeId === next?.beforeId) return;
    dropRef.current = next;
    setDrop(next);
  }

  function handleDragStart({ active }: DragStartEvent) {
    settle();
    setDraggingId(active.id as number);
    slots.current.clear();
  }

  function findDrop({ active, over }: Pick<DragMoveEvent, "active" | "over">): Drop | null {
    const list = over ? lists.current.get(over.id as Stage) : undefined;
    const rect = active.rect.current.translated;
    if (!over || !list || !rect) return null;
    setStep(rect.height + CARD_GAP);
    const stage = over.id as Stage;
    const measured = slotsOf(slots.current, stage, list, active.id as number);
    return { stage, ...dropPoint(measured, heightInList(rect, list)) };
  }

  function handleDragMove(event: DragMoveEvent) {
    setDropState(findDrop(event));
  }

  // A keyboard step to another column reports the new column only after the move.
  // The report at pick-up is skipped, because the gap shows once the card moves.
  function handleDragOver(event: DragOverEvent) {
    if (event.delta.x !== 0 || event.delta.y !== 0) handleDragMove(event);
  }

  function finish() {
    setDraggingId(null);
    setDropState(null);
    slots.current.clear();
  }

  function settle() {
    if (settleTimer.current === null) return;
    clearTimeout(settleTimer.current);
    settleTimer.current = null;
    finish();
  }

  function handleDragEnd(event: DragEndEvent) {
    // Worked out again here, because a quick flick can end before the last move
    // has been reported.
    const target = findDrop(event) ?? dropRef.current;
    const dealId = event.active.id as number;
    const deal = deals.find((item) => item.id === dealId);
    if (!target || !deal) return finish();

    const next = nextDealId(columns[deal.stage], dealId);
    if (deal.stage === target.stage && next === target.beforeId) return finish();

    // The gap stays open until the new order arrives, a tick later. Closing it now
    // would show the card back in its old place for a frame.
    settleTimer.current = setTimeout(settle, SETTLE_LIMIT_MS);
    onMove({ dealId, stage: target.stage, beforeDealId: target.beforeId });
    setLandedId(dealId);
  }

  // The new order has arrived, so the gap can close.
  const settleOnNewOrder = useEffectEvent(settle);
  useLayoutEffect(() => settleOnNewOrder(), [deals]);

  useEffect(() => {
    if (landedId === null) return;
    const timer = setTimeout(() => setLandedId(null), 400);
    return () => clearTimeout(timer);
  }, [landedId]);

  const activeDeal = draggingId === null ? undefined : deals.find((deal) => deal.id === draggingId);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={columnUnderCard}
      autoScroll={AUTO_SCROLL}
      onDragStart={handleDragStart}
      onDragMove={handleDragMove}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={finish}
    >
      <p id="board-instructions" className="sr-only">
        Press Space to pick up a deal, use the arrow keys to move it, and press Space to drop it. Press Enter to open
        it.
      </p>
      <Columns
        columns={columns}
        today={today}
        draggingId={draggingId}
        draggingStage={activeDeal?.stage ?? null}
        landedId={landedId}
        landedStage={deals.find((deal) => deal.id === landedId)?.stage ?? null}
        drop={drop}
        step={step}
        onAdd={onAdd}
        listRef={listRef}
      />
      <DragOverlay dropAnimation={null}>{activeDeal && <DealCardLifted deal={activeDeal} today={today} />}</DragOverlay>
    </DndContext>
  );
}
