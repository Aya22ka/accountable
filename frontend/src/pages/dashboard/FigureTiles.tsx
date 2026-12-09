// The four headline figures (DASH-2): won figures for the range, open pipeline for today.
import type { Dashboard } from "../../api/types";
import { formatCount, formatMoney, plural } from "../../lib/format";
import styles from "./Dashboard.module.css";
import { RANGES } from "./RangePicker";

export function winRate(won: number, lost: number): number | null {
  return won + lost === 0 ? null : Math.round((won / (won + lost)) * 100);
}

export function FigureTiles({ data }: { data: Dashboard }) {
  const rangeLabel = RANGES.find((r) => r.value === data.range)!.long;
  const rate = winRate(data.deals_won, data.deals_lost);
  const open = data.open_pipeline;
  const tiles = [
    {
      id: "revenue-won",
      label: "Revenue won",
      value: formatMoney(data.revenue_won),
      sub: `${plural(data.deals_won, "deal")} · ${rangeLabel}`,
      className: styles.t1,
    },
    {
      id: "deals-won",
      label: "Deals won",
      value: formatCount(data.deals_won),
      sub: `${rate === null ? "No closed deals" : `${rate}% win rate`} · ${formatCount(data.deals_lost)} lost`,
      className: styles.t2,
    },
    {
      id: "open-pipeline",
      label: "Open pipeline",
      value: formatMoney(open.value),
      sub: `${plural(open.count, "open deal")} · ${open.late} late`,
      className: styles.t3,
    },
    {
      id: "expected-revenue",
      label: "Expected revenue",
      value: formatMoney(open.expected_revenue),
      sub: "Value × probability of close",
      className: styles.t4,
    },
  ];
  return (
    <div className={styles.tiles}>
      {tiles.map((t) => (
        <section key={t.id} className={`${styles.tile} ${t.className}`} aria-labelledby={`tile-${t.id}`} data-testid={`tile-${t.id}`}>
          <h2 id={`tile-${t.id}`}>{t.label}</h2>
          <p className={styles.tileValue} data-testid="tile-value">
            {t.value}
          </p>
          <p className={styles.tileSub}>{t.sub}</p>
        </section>
      ))}
    </div>
  );
}
