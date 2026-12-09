// Deals won and lost per month (DASH-4): grouped bars, won in Sea Green and lost in the chart grey, with a legend.
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { MonthFigures } from "../../api/types";
import { Panel } from "../../components/Panel";
import { formatMonth, formatMonthLong } from "../../lib/format";
import styles from "./Dashboard.module.css";
import { MonthTable } from "./RevenueChart";
import { wonLostSummary } from "./summaries";

const WON = "#06D6A0";
const LOST = "#8FA3A9";
const AXIS = { fontSize: 11.5, fill: "#456C79", fontFamily: "JetBrains Mono, monospace" };

export function WonLostChart({ months }: { months: MonthFigures[] }) {
  const data = months.map((m) => ({ ...m, label: formatMonth(m.month) }));
  return (
    <Panel
      title="Deals won and lost"
      subtitle="Number of deals by month"
      action={
        <div className={styles.legend} aria-hidden="true">
          <span>
            <i className={styles.swatch} style={{ background: WON }} />
            Won
          </span>
          <span>
            <i className={styles.swatch} style={{ background: LOST }} />
            Lost
          </span>
        </div>
      }
    >
      <p className="visually-hidden" data-testid="won-lost-summary">
        {wonLostSummary(months)}
      </p>
      <div className={styles.chart} aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 34, right: 12, bottom: 0, left: 0 }} barGap={2} barCategoryGap="22%" accessibilityLayer={false}>
            <CartesianGrid stroke="#E1E8EA" vertical={false} />
            <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} interval={0} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} width={36} allowDecimals={false} />
            <Tooltip
              cursor={{ fill: "rgba(7, 59, 76, 0.04)" }}
              content={({ active, payload }) => {
                const m = payload?.[0]?.payload as MonthFigures | undefined;
                if (!active || !m) return null;
                return (
                  <div className={styles.tooltip}>
                    <strong>{formatMonthLong(m.month)}</strong>
                    <div>
                      Won <span className={styles.mono}>{m.deals_won}</span> · Lost <span className={styles.mono}>{m.deals_lost}</span>
                    </div>
                  </div>
                );
              }}
            />
            <Bar dataKey="deals_won" name="Won" fill={WON} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
            <Bar dataKey="deals_lost" name="Lost" fill={LOST} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <MonthTable
        caption="Deals won and lost by month"
        months={months}
        columns={[
          ["Won", (m) => String(m.deals_won)],
          ["Lost", (m) => String(m.deals_lost)],
        ]}
      />
    </Panel>
  );
}
