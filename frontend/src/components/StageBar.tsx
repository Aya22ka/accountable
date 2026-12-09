// The open pipeline by stage (DASH-6, PIPE-5): a bar split into the open stages, each as wide as its share of the
// open value, with each stage's value, count and expected revenue underneath. Used on the dashboard and the pipeline.
import type { Totals } from "../lib/pipeline";
import { formatMoneyShort, plural } from "../lib/format";
import { STAGE_COLORS, STAGE_LABELS, type Stage } from "../lib/stages";
import styles from "./StageBar.module.css";

export interface StageTotals extends Totals {
  stage: Stage;
}

export function StageBar({ stages, slim = false }: { stages: StageTotals[]; slim?: boolean }) {
  const total = stages.reduce((sum, s) => sum + s.value, 0);
  return (
    <div className={slim ? styles.slim : undefined} data-testid="stage-bar">
      <div className={styles.bar} aria-hidden="true">
        {total === 0 ? (
          <div className={styles.empty} />
        ) : (
          stages
            .filter((s) => s.value > 0)
            .map((s) => <div key={s.stage} className={styles.segment} style={{ flexGrow: s.value, background: STAGE_COLORS[s.stage] }} />)
        )}
      </div>
      <ul className={styles.labels} style={{ gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))` }}>
        {stages.map((s) => (
          <li key={s.stage} className={styles.label} data-testid={`stage-bar-${s.stage}`}>
            <span className={styles.name}>
              <span className={styles.dot} style={{ background: STAGE_COLORS[s.stage] }} aria-hidden="true" />
              {STAGE_LABELS[s.stage]}
            </span>
            <span className={styles.detail}>
              <span className={styles.mono}>{formatMoneyShort(s.value)}</span> · {plural(s.count, "deal")} ·{" "}
              <span className={styles.mono}>{formatMoneyShort(s.expected)}</span> expected
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
