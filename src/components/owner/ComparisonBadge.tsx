import { TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "../../lib/utils";
import { formatDelta } from "./format";

/* Delta vs previous period: icon + text + semantic color (never color alone).
   Good deltas read green, bad deltas red; "N/A" when uncomputable. */
export function ComparisonBadge({
  deltaPct,
  invert = false,
  label,
}: {
  deltaPct: number | null;
  invert?: boolean;
  label: string;
}) {
  if (deltaPct === null) {
    return (
      <span
        className="type-status rounded-full bg-cream-100 px-2 py-0.5 text-muted"
        title={`${label}: insufficient previous-period data`}
      >
        N/A
      </span>
    );
  }
  const up = deltaPct > 0.05;
  const down = deltaPct < -0.05;
  const good = invert ? down : up;
  const bad = invert ? up : down;
  return (
    <span
      className={cn(
        "type-status inline-flex items-center gap-1 rounded-full px-2 py-0.5",
        good && "bg-success-bg text-success",
        bad && "bg-error-bg text-error",
        !good && !bad && "bg-cream-100 text-muted",
      )}
      title={`${label}: ${formatDelta(deltaPct)} vs previous period`}
    >
      {up && <TrendingUp className="size-3" aria-hidden />}
      {down && <TrendingDown className="size-3" aria-hidden />}
      {formatDelta(deltaPct)}
    </span>
  );
}
