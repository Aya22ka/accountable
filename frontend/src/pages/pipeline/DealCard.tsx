// A card on the board (PIPE-1, spec 4.6). Open columns show the organization, a probability meter and the close
// date with a "Late" badge; Won and Lost show a compact card.
import { CalendarDays } from "lucide-react";
import { memo, type CSSProperties, type HTMLAttributes, type Ref } from "react";
import { Link } from "react-router";
import type { Deal } from "../../api/types";
import { LateBadge } from "../../components/Badges";
import { formatDate, formatMoneyShort, formatPercent } from "../../lib/format";
import { isOpen, STAGE_COLORS } from "../../lib/stages";
import { MoveMenu, type MoveActions } from "./MoveMenu";
import styles from "./Pipeline.module.css";

export interface DealCardProps extends Partial<MoveActions> {
  deal: Deal;
  /** Where the dragged card will land: same height, contents hidden. */
  placeholder?: boolean;
  /** The copy that follows the pointer while dragging. */
  lifted?: boolean;
  style?: CSSProperties;
  cardRef?: Ref<HTMLLIElement>;
  /** dnd-kit's attributes and listeners for dragging. */
  dragProps?: HTMLAttributes<HTMLLIElement>;
  onOpen?: () => void;
}

/**
 * The card's outer element, which dnd-kit re-renders on every change to the board, around a memoized body that only
 * re-renders when its own deal changes (NFR-1: a move must show at once with hundreds of cards on the board).
 */
export function DealCard({ deal, placeholder, lifted, style, cardRef, dragProps, onOpen, onMoveToStage, onMoveUp, onMoveDown }: DealCardProps) {
  const open = isOpen(deal.stage);
  const nameId = `deal-card-${deal.id}`;
  const className = [styles.card, !open && styles.compact, placeholder && styles.placeholder, lifted && styles.lifted]
    .filter(Boolean)
    .join(" ");
  return (
    <li
      ref={cardRef}
      className={className}
      style={style}
      data-testid="deal-card"
      data-deal-id={deal.id}
      aria-labelledby={nameId}
      {...dragProps}
      onClick={(event) => {
        // The name link and the menu do their own thing.
        if ((event.target as HTMLElement).closest("a, button, [role=menu]")) return;
        onOpen?.();
      }}
    >
      <CardBody deal={deal} lifted={lifted} nameId={nameId} onMoveToStage={onMoveToStage} onMoveUp={onMoveUp} onMoveDown={onMoveDown} />
    </li>
  );
}

const CardBody = memo(function CardBody({
  deal,
  lifted,
  nameId,
  onMoveToStage,
  onMoveUp,
  onMoveDown,
}: Partial<MoveActions> & { deal: Deal; lifted?: boolean; nameId: string }) {
  const open = isOpen(deal.stage);
  return (
    <>
      <div className={styles.cardTop}>
        <h3 id={nameId}>
          <Link to={`/deals/${deal.id}`} tabIndex={lifted ? -1 : undefined}>
            {deal.name}
          </Link>
        </h3>
        {onMoveToStage && !lifted && (
          <MoveMenu name={deal.name} stage={deal.stage} onMoveToStage={onMoveToStage} onMoveUp={onMoveUp} onMoveDown={onMoveDown} />
        )}
      </div>
      {open && deal.organization_name && <div className={styles.org}>{deal.organization_name}</div>}
      {open && (
        <div className={styles.meter} aria-hidden="true">
          <i style={{ width: `${deal.probability}%`, background: STAGE_COLORS[deal.stage] }} />
        </div>
      )}
      <div className={styles.meta}>
        {/* Short, as spec 4.7 asks for cards; "USD" is in the column heading. */}
        <span className={styles.value}>{formatMoneyShort(deal.value)}</span>
        <span className={styles.probability}>
          <span className="visually-hidden">Probability </span>
          {formatPercent(deal.probability)}
        </span>
      </div>
      {open && (
        <div className={`${styles.date} ${deal.late ? styles.late : ""}`}>
          <CalendarDays size={13} aria-hidden="true" className={styles.dateIcon} />
          <span className={styles.mono}>
            <span className="visually-hidden">Close date </span>
            {formatDate(deal.close_date)}
          </span>
          {deal.late && <LateBadge />}
        </div>
      )}
    </>
  );
});
