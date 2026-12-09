// One stage's column: heading with count, value and expected revenue, an "Add deal" button, and its cards.
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Plus } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Deal } from "../../api/types";
import { Button } from "../../components/Button";
import { formatMoney } from "../../lib/format";
import { totalsOf } from "../../lib/pipeline";
import { isOpen, STAGE_COLORS, STAGE_LABELS, type Stage } from "../../lib/stages";
import { DealCard } from "./DealCard";
import type { MoveActions } from "./MoveMenu";
import styles from "./Pipeline.module.css";

export const columnId = (stage: Stage) => `column-${stage}`;

/** Cards shown at first in each column, and how many more each "Show more" adds (NFR-1 with thousands of deals). */
export const FIRST_CARDS = 25;
const MORE_CARDS = 50;

export interface CardActions {
  open: (deal: Deal) => void;
  moveToStage: (deal: Deal, stage: Stage) => void;
  moveBy: (deal: Deal, step: -1 | 1) => void;
}

interface ColumnProps {
  stage: Stage;
  deals: Deal[];
  /** The stage the pointer is over while dragging. */
  highlighted: boolean;
  /** The card being dragged, which is always shown. */
  activeId: number | null;
  onAdd: (stage: Stage) => void;
  actions: CardActions;
}

function tint(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, 0.12)`;
}

const dollars = (value: number) => formatMoney(value).replace(" USD", "");

export const Column = memo(function Column({ stage, deals, highlighted, activeId, onAdd, actions }: ColumnProps) {
  const totals = useMemo(() => totalsOf(deals), [deals]);
  const [limit, setLimit] = useState(FIRST_CARDS);
  const activeIndex = activeId === null ? -1 : deals.findIndex((d) => d.id === activeId);
  const shown = deals.slice(0, Math.max(limit, activeIndex + 1));
  const hidden = deals.length - shown.length;
  // A drop on the column's empty space lands just below the last card shown, never among the hidden ones.
  const { setNodeRef } = useDroppable({ id: columnId(stage), data: { stage, type: "column", shown: shown.length } });
  const label = STAGE_LABELS[stage];
  const headingId = `column-heading-${stage}`;
  return (
    <section
      className={styles.column}
      aria-labelledby={headingId}
      data-testid={`column-${stage}`}
      style={highlighted ? { background: tint(STAGE_COLORS[stage]) } : undefined}
    >
      <div className={styles.heading}>
        <div className={styles.headTop}>
          <span className={styles.dot} style={{ background: STAGE_COLORS[stage] }} aria-hidden="true" />
          <h2 id={headingId}>{label}</h2>
          <span className={styles.count} data-testid="column-count">
            <span className="visually-hidden">, </span>
            {totals.count}
            <span className="visually-hidden"> {totals.count === 1 ? "deal" : "deals"}</span>
          </span>
          <Button variant="ghost" iconOnly size="small" label={`Add deal in ${label}`} className={styles.add} onClick={() => onAdd(stage)}>
            <Plus size={15} aria-hidden="true" />
          </Button>
        </div>
        <div className={styles.sub} data-testid="column-totals">
          <span className={styles.mono}>{dollars(totals.value)}</span>
          <span className={styles.exp}>
            <span className={styles.mono}>{dollars(totals.expected)}</span> expected
          </span>
        </div>
        {!isOpen(stage) && <div className={styles.note}>Closed in the last 90 days</div>}
      </div>
      <SortableContext id={columnId(stage)} items={shown.map((d) => d.id)} strategy={verticalListSortingStrategy}>
        <ul className={styles.cards} ref={setNodeRef} aria-label={`${label} deals`}>
          {shown.map((deal, index) => (
            <SortableCard
              key={deal.id}
              deal={deal}
              actions={actions}
              first={index === 0}
              last={index === deals.length - 1}
            />
          ))}
          {deals.length === 0 && <li className={styles.emptyColumn}>No deals</li>}
          {hidden > 0 && <ShowMore count={hidden} onShow={() => setLimit((l) => l + MORE_CARDS)} />}
        </ul>
      </SortableContext>
    </section>
  );
});

/** "Show more" at the foot of a long column. It also loads more by itself when scrolled into view. */
function ShowMore({ count, onShow }: { count: number; onShow: () => void }) {
  const ref = useRef<HTMLLIElement>(null);
  const show = useRef(onShow);
  show.current = onShow;
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && show.current(), {
      root: node.parentElement,
      rootMargin: "200px",
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [count]);
  return (
    <li ref={ref} className={styles.showMore}>
      <Button size="small" variant="secondary" onClick={onShow}>
        Show more ({count} more)
      </Button>
    </li>
  );
}

const SortableCard = memo(function SortableCard({
  deal,
  actions,
  first,
  last,
}: {
  deal: Deal;
  actions: CardActions;
  first: boolean;
  last: boolean;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: deal.id,
    data: { stage: deal.stage, type: "card" },
    attributes: { role: "listitem", roleDescription: "draggable deal" },
  });
  // Stable callbacks, so the card's memoized body skips the re-renders dnd-kit causes.
  const menu: MoveActions = useMemo(
    () => ({
      onMoveToStage: (stage: Stage) => actions.moveToStage(deal, stage),
      onMoveUp: first ? undefined : () => actions.moveBy(deal, -1),
      onMoveDown: last ? undefined : () => actions.moveBy(deal, 1),
    }),
    [actions, deal, first, last],
  );
  const cardRef = useCallback(
    (node: HTMLLIElement | null) => {
      // The card itself picks up: Enter on its name link opens the deal instead.
      setNodeRef(node);
      setActivatorNodeRef(node);
    },
    [setNodeRef, setActivatorNodeRef],
  );
  return (
    <DealCard
      deal={deal}
      cardRef={cardRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      placeholder={isDragging}
      dragProps={{ ...attributes, ...listeners }}
      onOpen={() => actions.open(deal)}
      {...menu}
    />
  );
});
