// Revenue won per month (DASH-3): a 2 px Sea Green line over a light area, the highest and latest months labelled.
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { MonthFigures } from "../../api/types";
import { Panel } from "../../components/Panel";
import { formatMoney, formatMoneyShort, formatMonth, formatMonthLong } from "../../lib/format";
import styles from "./Dashboard.module.css";
import { revenueSummary } from "./summaries";

const GREEN = "#06D6A0";
const AXIS = { fontSize: 11.5, fill: "#456C79", fontFamily: "JetBrains Mono, monospace" };

/** Round steps for the money axis: 0, $50k, $100k… rather than 0, $45k, $90k. */
export function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1000];
  const raw = max / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw)!;
  const ticks = [];
  for (let v = 0; v < max + step; v += step) ticks.push(v);
  return ticks;
}

interface LabelProps {
  x?: number | string;
  y?: number | string;
  index?: number;
  value?: unknown;
}

export function RevenueChart({ months, today }: { months: MonthFigures[]; today: string }) {
  const latestIndex = months.length - 1;
  const peakIndex = months.reduce((best, m, i) => (m.revenue_won > months[best].revenue_won ? i : best), 0);
  const current = months[latestIndex]?.month === today.slice(0, 7);
  const data = months.map((m) => ({ ...m, label: formatMonth(m.month) }));
  const ticks = niceTicks(Math.max(...months.map((m) => m.revenue_won), 0));

  const PointLabel = ({ x: rawX = 0, y: rawY = 0, index = -1, value = 0 }: LabelProps) => {
    if (index !== peakIndex && index !== latestIndex) return null;
    const x = Number(rawX);
    const y = Number(rawY);
    if (index === latestIndex) {
      // The latest month sits at the right edge: label it to the right of the point.
      return (
        <g>
          <text x={x + 9} y={y - 2} fontSize={12} fontWeight={600} fill="#073B4C" fontFamily="JetBrains Mono, monospace">
            {formatMoneyShort(Number(value))}
          </text>
          {current && (
            <text x={x + 9} y={y + 12} fontSize={11} fill="#456C79">
              to date
            </text>
          )}
        </g>
      );
    }
    return (
      <text x={x} y={y - 10} textAnchor="middle" fontSize={12} fontWeight={600} fill="#073B4C" fontFamily="JetBrains Mono, monospace">
        {formatMoneyShort(Number(value))}
      </text>
    );
  };

  const summary = revenueSummary(months, today);
  return (
    <Panel
      title="Revenue won"
      subtitle={`By month, USD${current ? ` · ${formatMonthLong(months[latestIndex].month).split(" ")[0]} is month to date` : ""}`}
    >
      <p className="visually-hidden" data-testid="revenue-summary">
        {summary}
      </p>
      <div className={styles.chart} aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 34, right: 58, bottom: 0, left: 0 }} accessibilityLayer={false}>
            <defs>
              <linearGradient id="revenue-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={GREEN} stopOpacity={0.22} />
                <stop offset="100%" stopColor={GREEN} stopOpacity={0.03} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#E1E8EA" vertical={false} />
            <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} interval={0} />
            <YAxis
              tick={AXIS}
              tickLine={false}
              axisLine={false}
              width={52}
              ticks={ticks}
              domain={[0, ticks[ticks.length - 1]]}
              tickFormatter={(v: number) => formatMoneyShort(v)}
              label={{ value: "USD", position: "top", offset: 16, fontSize: 11, fill: "#456C79" }}
            />
            <Tooltip
              cursor={{ stroke: "#8FA3A9", strokeDasharray: "3 3" }}
              content={({ active, payload }) => {
                const m = payload?.[0]?.payload as MonthFigures | undefined;
                if (!active || !m) return null;
                return (
                  <div className={styles.tooltip}>
                    <strong>
                      {formatMonthLong(m.month)}
                      {current && m.month === months[latestIndex].month ? " (to date)" : ""}
                    </strong>
                    <span className={styles.mono}>{formatMoney(m.revenue_won)}</span>
                  </div>
                );
              }}
            />
            <Area
              type="linear"
              dataKey="revenue_won"
              stroke={GREEN}
              strokeWidth={2}
              fill="url(#revenue-fill)"
              dot={{ r: 3.5, fill: GREEN, stroke: "#fff", strokeWidth: 1.5 }}
              activeDot={{ r: 5, fill: GREEN, stroke: "#fff", strokeWidth: 2 }}
              label={PointLabel}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <MonthTable caption="Revenue won by month" months={months} columns={[["Revenue won", (m) => formatMoney(m.revenue_won)]]} />
    </Panel>
  );
}

/** The chart's figures as a table, for screen readers. */
export function MonthTable({
  caption,
  months,
  columns,
}: {
  caption: string;
  months: MonthFigures[];
  columns: [string, (m: MonthFigures) => string][];
}) {
  return (
    <table className="visually-hidden">
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">Month</th>
          {columns.map(([name]) => (
            <th key={name} scope="col">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {months.map((m) => (
          <tr key={m.month}>
            <th scope="row">{formatMonthLong(m.month)}</th>
            {columns.map(([name, cell]) => (
              <td key={name}>{cell(m)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
