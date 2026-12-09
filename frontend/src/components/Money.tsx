import { formatDate, formatMoney, formatMoneyShort } from "../lib/format";

export function Money({ value, short = false, className }: { value: number; short?: boolean; className?: string }) {
  return <span className={["mono", className].filter(Boolean).join(" ")}>{short ? formatMoneyShort(value) : formatMoney(value)}</span>;
}

export function DateText({ date, className }: { date: string | null | undefined; className?: string }) {
  if (!date) return <span className={className} aria-label="None">–</span>;
  return (
    <time dateTime={date} className={["mono", className].filter(Boolean).join(" ")}>
      {formatDate(date)}
    </time>
  );
}
