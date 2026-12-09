// The dashboard's range (DASH-1), kept in the URL as ?range=. Last 12 months is the default.
import { useSearchParams } from "react-router";
import type { DashboardRange } from "../../api/types";
import styles from "./Dashboard.module.css";

export const RANGES: { value: DashboardRange; label: string; long: string }[] = [
  { value: "3m", label: "3 months", long: "last 3 months" },
  { value: "6m", label: "6 months", long: "last 6 months" },
  { value: "12m", label: "12 months", long: "last 12 months" },
  { value: "ytd", label: "Year to date", long: "year to date" },
];

export const DEFAULT_RANGE: DashboardRange = "12m";

export function useRange(): [DashboardRange, (range: DashboardRange) => void] {
  const [params, setParams] = useSearchParams();
  const value = params.get("range");
  const range = RANGES.some((r) => r.value === value) ? (value as DashboardRange) : DEFAULT_RANGE;
  const setRange = (next: DashboardRange) =>
    setParams((previous) => {
      const params = new URLSearchParams(previous);
      if (next === DEFAULT_RANGE) params.delete("range");
      else params.set("range", next);
      return params;
    });
  return [range, setRange];
}

export function RangePicker({ range, onChange }: { range: DashboardRange; onChange: (range: DashboardRange) => void }) {
  return (
    <div className={styles.range} role="group" aria-label="Range">
      {RANGES.map((r) => (
        <button key={r.value} type="button" aria-pressed={r.value === range} onClick={() => onChange(r.value)}>
          {r.label}
        </button>
      ))}
    </div>
  );
}
