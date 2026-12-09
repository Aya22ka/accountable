// The funnel (DASH-5, Decision 7): for deals created in the range, the value that reached each stage.
import type { Dashboard } from "../../api/types";
import { Panel } from "../../components/Panel";
import { formatMoney, formatMoneyShort } from "../../lib/format";
import { STAGE_COLORS, STAGE_LABELS } from "../../lib/stages";
import styles from "./Dashboard.module.css";
import { RANGES } from "./RangePicker";

export function Funnel({ data }: { data: Dashboard }) {
  const first = data.funnel[0]?.value ?? 0;
  const max = Math.max(...data.funnel.map((f) => f.value), 0);
  const rangeLabel = RANGES.find((r) => r.value === data.range)!.long;
  return (
    <Panel title="Funnel" subtitle={`Deals created in the ${rangeLabel}`}>
      {first === 0 ? (
        <p className={styles.quiet}>No deals were created in this range.</p>
      ) : (
        <ul className={styles.funnel}>
          {data.funnel.map((f) => {
            const share = first ? Math.round((f.value / first) * 100) : 0;
            return (
              <li key={f.stage} className={styles.fnRow} data-testid={`funnel-${f.stage}`}>
                <span className={styles.fnName}>
                  {STAGE_LABELS[f.stage]}
                  <span className={styles.fnShare}>{share}% of New</span>
                </span>
                <span className={styles.fnTrack} aria-hidden="true">
                  <span
                    className={styles.fnBar}
                    style={{ display: "block", width: `${max ? (f.value / max) * 100 : 0}%`, background: STAGE_COLORS[f.stage] }}
                  />
                </span>
                <span className={styles.fnValue}>
                  <span aria-hidden="true">{formatMoneyShort(f.value)}</span>
                  <span className="visually-hidden">{formatMoney(f.value)}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
