import { CalendarDays } from "lucide-react";
import type { DateRangeKey } from "../../types/analytics";
import { RANGE_OPTIONS } from "../../services/mockAnalyticsService";

/* Single source of truth for the dashboard period — one control drives every
   widget below it. */
export function DateRangeSelect({ value, onChange }: { value: DateRangeKey; onChange: (key: DateRangeKey) => void }) {
  return (
    <label className="inline-flex items-center gap-2 rounded-2xl border border-border bg-card px-3 py-2 shadow-xs">
      <CalendarDays className="size-4 shrink-0 text-muted" aria-hidden />
      <span className="sr-only">Select date range</span>
      <select
        value={value}
        onChange={(e) => {
          onChange(e.target.value as DateRangeKey);
        }}
        className="bg-transparent text-[0.875rem] font-semibold text-foreground"
        aria-label="Dashboard date range"
      >
        {RANGE_OPTIONS.map((o) => (
          <option key={o.key} value={o.key}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
