// The board (PIPE-1 to PIPE-3): four open columns and the closed column with Won above Lost, with drag and drop
// by mouse and keyboard. While a card is dragged across columns, the board shows it in the column under the pointer
// (a preview built with the same `applyMove` as saved moves); dropping hands one Move to the page's queue.
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  useSensor,
  useSensors,
  type Active,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type Over,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Deal } from "../../api/types";
import { applyMove, changesNothing, columnOf, groupByStage, moveBy, moveToStage, placeAt, type Move } from "../../lib/pipeline";
import { OPEN_STAGES, STAGE_LABELS, type Stage } from "../../lib/stages";
import { Column, type CardActions } from "./Column";
import { DealCard } from "./DealCard";
import styles from "./Pipeline.module.css";

interface BoardProps {
  /** The board as shown: confirmed by the server, with pending moves applied. */
  deals: Deal[];
  today: string;
  onMove: (move: Move) => void;
  onAdd: (stage: Stage) => void;
  onOpen: (deal: Deal) => void;
}

interface Target {
  stage: Stage;
  /** The place in the column, counted from 0 without the dragged card. */
  index: number;
}

const INSTRUCTIONS =
  "To move a deal, press Space or Enter to pick it up. Use the arrow keys to move it between and within columns, " +
  "then Space or Enter to drop it, or Escape to cancel. Each card's Move menu does the same.";

/** Where a drop over `over` would put the active card. */
function targetOf(board: Deal[], active: Active, over: Over): Target | null {
  const activeDeal = board.find((d) => d.id === active.id);
  if (!activeDeal) return null;
  const data = over.data.current as { type?: string; stage?: Stage; shown?: number } | undefined;
  if (data?.type === "column" && data.stage) {
    const others = columnOf(board, data.stage).filter((d) => d.id !== active.id);
    if (data.stage === activeDeal.stage) return null; // the gaps in its own column: leave it where it is
    // Just below the last card shown: in a long column, the cards past "Show more" stay below it.
    return { stage: data.stage, index: Math.min(others.length, data.shown ?? others.length) };
  }
  const overDeal = board.find((d) => d.id === over.id);
  if (!overDeal) return null;
  // The dragged card takes the place of the card it's over, in its own column or another, as a sortable list does.
  // (Going by which half of the card the pointer is on makes the placeholder flicker: once the card is shown below,
  // the pointer is still over the card above it.) To go below the last card, drop on the space under it.
  return { stage: overDeal.stage, index: columnOf(board, overDeal.stage).findIndex((d) => d.id === over.id) };
}

export function Board({ deals, today, onMove, onAdd, onOpen }: BoardProps) {
  const [activeId, setActiveId] = useState<number | null>(null);
  const [preview, setPreview] = useState<Move | null>(null);
  const shown = useMemo(() => (preview ? applyMove(deals, preview, today) : deals), [deals, preview, today]);
  const shownRef = useRef(shown);
  shownRef.current = shown;
  const dealsRef = useRef(deals);
  dealsRef.current = deals;
  const spoken = useRef("");

  // When the preview moves the card into another column, the columns change size, and for a moment the pointer can
  // seem to be over the column it came from. That moves it back, then forward again, until React stops with
  // "Maximum update depth exceeded". So until the next frame, collisions stay on the target it was just moved to.
  // (dnd-kit's own multi-column example does the same.)
  const justMoved = useRef(false);
  const lastOverId = useRef<UniqueIdentifier | null>(null);
  const collisionDetection = useCallback<CollisionDetection>((args) => {
    if (justMoved.current && lastOverId.current !== null) return [{ id: lastOverId.current }];
    const collisions = closestCorners(args);
    lastOverId.current = collisions[0]?.id ?? null;
    return collisions;
  }, []);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      justMoved.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [preview]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const nameOf = (id: Active["id"]) => dealsRef.current.find((d) => d.id === id)?.name ?? "The deal";
  const describe = (target: Target, board: Deal[], id: Active["id"]) => {
    const count = columnOf(board, target.stage).filter((d) => d.id !== id).length + 1;
    return `${STAGE_LABELS[target.stage]}, position ${target.index + 1} of ${count}`;
  };

  function handleDragStart({ active }: DragStartEvent) {
    setActiveId(Number(active.id));
    setPreview(null);
    const deal = dealsRef.current.find((d) => d.id === active.id);
    if (deal) {
      const column = columnOf(dealsRef.current, deal.stage);
      const index = column.findIndex((d) => d.id === deal.id);
      spoken.current = `Picked up ${deal.name}. It's in ${STAGE_LABELS[deal.stage]}, position ${index + 1} of ${column.length}.`;
    }
  }

  function handleDragOver({ active, over }: DragOverEvent) {
    if (!over) return;
    const board = shownRef.current;
    const target = targetOf(board, active, over);
    if (!target) return;
    spoken.current = `${nameOf(active.id)}: ${describe(target, board, active.id)}.`;
    const current = board.find((d) => d.id === active.id);
    if (current && current.stage !== target.stage) {
      // Across columns the board itself changes, so the card shows in its new column at once.
      justMoved.current = true;
      lastOverId.current = over.id;
      setPreview(placeAt(board, Number(active.id), target.stage, target.index));
    }
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    const board = shownRef.current;
    const target = over ? targetOf(board, active, over) : null;
    const current = board.find((d) => d.id === active.id);
    let move: Move | null = null;
    if (target) move = placeAt(board, Number(active.id), target.stage, target.index);
    else if (over && current) move = placeAt(board, current.id, current.stage, columnOf(board, current.stage).findIndex((d) => d.id === current.id));
    setActiveId(null);
    setPreview(null);
    justMoved.current = false;
    lastOverId.current = null;
    if (move && !changesNothing(dealsRef.current, move)) {
      const after = applyMove(dealsRef.current, move, today);
      const column = columnOf(after, move.toStage);
      spoken.current = `${nameOf(active.id)} dropped in ${STAGE_LABELS[move.toStage]}, position ${column.findIndex((d) => d.id === move.dealId) + 1} of ${column.length}.`;
      onMove(move);
    } else {
      spoken.current = `${nameOf(active.id)} was dropped back where it was.`;
    }
  }

  function handleDragCancel({ active }: { active: Active }) {
    setActiveId(null);
    setPreview(null);
    justMoved.current = false;
    lastOverId.current = null;
    spoken.current = `Moving ${nameOf(active.id)} was cancelled. It's back where it was.`;
  }

  // dnd-kit calls our handlers first, then asks for the words to announce.
  const announcements: Announcements = {
    onDragStart: () => spoken.current,
    onDragOver: () => spoken.current,
    onDragMove: () => undefined,
    onDragEnd: () => spoken.current,
    onDragCancel: () => spoken.current,
  };

  const actions = useMemo<CardActions>(
    () => ({
      open: onOpen,
      moveToStage: (deal, stage) => onMove(moveToStage(dealsRef.current, deal.id, stage)),
      moveBy: (deal, step) => {
        const move = moveBy(dealsRef.current, deal.id, step);
        if (move) onMove(move);
      },
    }),
    [onMove, onOpen],
  );

  // A column keeps the same array while its cards are unchanged, so a move re-renders only the columns it touches.
  const previousColumns = useRef<Record<Stage, Deal[]> | null>(null);
  const columns = useMemo(() => {
    const next = groupByStage(shown);
    const previous = previousColumns.current;
    if (previous) {
      for (const stage of Object.keys(next) as Stage[]) {
        const old = previous[stage];
        if (old.length === next[stage].length && old.every((d, i) => d === next[stage][i])) next[stage] = old;
      }
    }
    previousColumns.current = next;
    return next;
  }, [shown]);
  const activeDeal = activeId === null ? null : shown.find((d) => d.id === activeId) ?? null;
  const column = (stage: Stage) => (
    <Column
      key={stage}
      stage={stage}
      deals={columns[stage]}
      highlighted={activeDeal?.stage === stage}
      activeId={activeDeal?.stage === stage ? activeId : null}
      onAdd={onAdd}
      actions={actions}
    />
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
      accessibility={{ announcements, screenReaderInstructions: { draggable: INSTRUCTIONS } }}
    >
      <div className={styles.scroller}>
        <div className={styles.board} data-testid="board">
          {OPEN_STAGES.map(column)}
          <div className={styles.closed}>
            {column("won")}
            {column("lost")}
          </div>
        </div>
      </div>
      <DragOverlay>
        {activeDeal ? (
          <ul className={styles.overlay} aria-hidden="true">
            <DealCard deal={activeDeal} lifted />
          </ul>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
