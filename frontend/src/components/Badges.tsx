import type { Status } from "../api/types";
import { STAGE_COLORS, STAGE_LABELS, STAGE_TEXT_COLORS, type Stage } from "../lib/stages";
import styles from "./Badges.module.css";

/** A light tint of a color, as a CSS color. 12% keeps every badge's text at 4.5:1 or more (NFR-5). */
function tint(hex: string, alpha = 0.12) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/**
 * Cerulean's text shade (#0F789B) reaches 4.5:1 on white but not on its own tint, so Cerulean badges use a slightly
 * darker shade (4.76:1 on the tint).
 */
const CERULEAN_ON_TINT = "#0E7194";

export function StageBadge({ stage }: { stage: Stage }) {
  const background = stage === "lost" ? STAGE_COLORS.lost : tint(STAGE_COLORS[stage]);
  const color = stage === "negotiation" ? CERULEAN_ON_TINT : STAGE_TEXT_COLORS[stage];
  return (
    <span className={styles.badge} style={{ background, color }}>
      <span className={styles.dot} style={{ background: STAGE_COLORS[stage] }} aria-hidden="true" />
      {STAGE_LABELS[stage]}
    </span>
  );
}

export const STATUS_LABELS: Record<Status, string> = {
  lead: "Lead",
  qualified: "Qualified",
  customer: "Customer",
};

const STATUS_COLORS: Record<Status, { fill: string; text: string }> = {
  lead: { fill: "#118AB2", text: CERULEAN_ON_TINT },
  qualified: { fill: "#FFC145", text: "#8C6A26" },
  customer: { fill: "#06D6A0", text: "#047E5E" },
};

export function StatusBadge({ status }: { status: Status }) {
  const { fill, text } = STATUS_COLORS[status];
  return (
    <span className={styles.badge} style={{ background: tint(fill), color: text }}>
      {STATUS_LABELS[status]}
    </span>
  );
}

export function LateBadge() {
  return <span className={`${styles.badge} ${styles.alert}`}>Late</span>;
}

export function OverdueBadge() {
  return <span className={`${styles.badge} ${styles.alert}`}>Overdue</span>;
}

export function CountBadge({ count, alert = false }: { count: number; alert?: boolean }) {
  return (
    <span
      className={`${styles.badge} ${styles.count} ${alert ? styles.alert : ""}`}
      style={alert ? undefined : { background: "var(--soft)", color: "var(--midnight)" }}
    >
      {count}
    </span>
  );
}
