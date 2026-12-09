// Money, percentages, dates and times, as spec 4.7 asks.

const wholeDollars = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "$48,000 USD": money in full, always with its currency. */
export function formatMoney(value: number): string {
  const sign = value < 0 ? "-" : "";
  return `${sign}$${wholeDollars.format(Math.abs(Math.round(value)))} USD`;
}

/** "$48k": money in tight places, where "USD" is in the heading or axis title. */
export function formatMoneyShort(value: number): string {
  const sign = value < 0 ? "-" : "";
  const v = Math.abs(value);
  const trim = (n: number, digits: number) => n.toFixed(digits).replace(/\.?0+$/, "");
  if (v >= 1_000_000) {
    const m = v / 1_000_000;
    return `${sign}$${trim(m, m < 10 ? 2 : 1)}M`;
  }
  if (v >= 1_000) {
    const k = v / 1_000;
    const text = k < 100 ? trim(k, 1) : String(Math.round(k));
    return text === "1000" ? `${sign}$1M` : `${sign}$${text}k`;
  }
  return `${sign}$${Math.round(v)}`;
}

/** "75%" */
export function formatPercent(value: number): string {
  return `${Math.round(value)}%`;
}

/** "1,234" */
export function formatCount(value: number): string {
  return wholeDollars.format(value);
}

/** Expected revenue: value × probability ÷ 100, rounded to the dollar, halves up (as the server does). */
export function expectedRevenue(value: number, probability: number): number {
  return Math.floor((value * probability + 50) / 100);
}

/** A calendar date "2026-12-09" as a local Date at midnight, with no time-zone shift. */
export function parseDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** A local Date as a calendar date "2026-12-09". */
export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** "9 Dec 2026" */
export function formatDate(iso: string): string {
  const d = parseDate(iso);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

/** "Wednesday 9 December 2026" */
export function formatLongDate(iso: string): string {
  const d = parseDate(iso);
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
}

/** "Dec", or "Dec 2026" with the year. From "2026-12". */
export function formatMonth(yearMonth: string, withYear = false): string {
  const [y, m] = yearMonth.split("-").map(Number);
  return withYear ? `${MONTHS_SHORT[m - 1]} ${y}` : MONTHS_SHORT[m - 1];
}

/** "December 2026", from "2026-12". */
export function formatMonthLong(yearMonth: string): string {
  const [y, m] = yearMonth.split("-").map(Number);
  return `${MONTHS_LONG[m - 1]} ${y}`;
}

/** "14:30", in local time, from a UTC timestamp. */
export function formatTime(timestamp: string): string {
  const d = new Date(timestamp);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** "9 Dec 2026", the local date of a UTC timestamp. */
export function formatTimestampDate(timestamp: string): string {
  return formatDate(toIsoDate(new Date(timestamp)));
}

/** "9 Dec 2026 · 14:30" */
export function formatDateTime(timestamp: string): string {
  return `${formatTimestampDate(timestamp)} · ${formatTime(timestamp)}`;
}

function daysBetween(fromIso: string, toIso: string): number {
  const ms = parseDate(toIso).getTime() - parseDate(fromIso).getTime();
  return Math.round(ms / 86_400_000);
}

/** Follow-up dates: "Today", "Tomorrow", "3 days overdue", or the date. */
export function formatFollowUp(dueIso: string, todayIso: string): string {
  const days = daysBetween(todayIso, dueIso);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "1 day overdue";
  if (days < -1) return `${-days} days overdue`;
  return formatDate(dueIso);
}

/** Recent activity: "Just now", "5 minutes ago", "2 hours ago", "Yesterday", or the date. */
export function formatAgo(timestamp: string, now: Date = new Date()): string {
  const then = new Date(timestamp);
  const minutes = Math.floor((now.getTime() - then.getTime()) / 60_000);
  const sameDay = toIsoDate(then) === toIsoDate(now);
  if (minutes < 1) return "Just now";
  if (minutes < 60 && sameDay) return minutes === 1 ? "1 minute ago" : `${minutes} minutes ago`;
  if (sameDay) {
    const hours = Math.floor(minutes / 60);
    return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  }
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (toIsoDate(then) === toIsoDate(yesterday)) return "Yesterday";
  return formatTimestampDate(timestamp);
}

/** "1–50 of 2,140" */
export function formatRange(first: number, last: number, total: number): string {
  if (total === 0) return "0 of 0";
  return `${formatCount(first)}–${formatCount(last)} of ${formatCount(total)}`;
}

/** "1 deal", "3 deals" */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${formatCount(count)} ${count === 1 ? one : many}`;
}
