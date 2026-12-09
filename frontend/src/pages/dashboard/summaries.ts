// Text summaries of the charts for screen readers (DASH-9). The figures also show in the tiles.
import type { MonthFigures } from "../../api/types";
import { formatMoney, formatMonthLong, plural } from "../../lib/format";

export function revenueSummary(months: MonthFigures[], today: string): string {
  if (months.length === 0) return "No months to show.";
  const total = months.reduce((s, m) => s + m.revenue_won, 0);
  const peak = months.reduce((best, m) => (m.revenue_won > best.revenue_won ? m : best), months[0]);
  const latest = months[months.length - 1];
  const toDate = latest.month === today.slice(0, 7) ? " so far" : "";
  const parts = [
    `Revenue won from ${formatMonthLong(months[0].month)} to ${formatMonthLong(latest.month)}: ${formatMoney(total)} in total.`,
    total > 0 ? `Highest month: ${formatMonthLong(peak.month)}, ${formatMoney(peak.revenue_won)}.` : "",
    `${formatMonthLong(latest.month)}${toDate}: ${formatMoney(latest.revenue_won)}.`,
  ];
  return parts.filter(Boolean).join(" ");
}

export function wonLostSummary(months: MonthFigures[]): string {
  if (months.length === 0) return "No months to show.";
  const won = months.reduce((s, m) => s + m.deals_won, 0);
  const lost = months.reduce((s, m) => s + m.deals_lost, 0);
  const latest = months[months.length - 1];
  return (
    `From ${formatMonthLong(months[0].month)} to ${formatMonthLong(latest.month)}, ${plural(won, "deal")} won and ${lost} lost. ` +
    `${formatMonthLong(latest.month)}: ${won === 0 && lost === 0 ? "none" : `${latest.deals_won} won, ${latest.deals_lost} lost`}.`
  );
}
