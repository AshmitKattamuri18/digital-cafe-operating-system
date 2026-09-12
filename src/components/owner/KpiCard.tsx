import type { LucideIcon } from "lucide-react";
import type { KPIValue } from "../../types/analytics";
import { Card, CardContent } from "../ui/Card";
import { ComparisonBadge } from "./ComparisonBadge";

/* KPI card: big value, comparison badge, screen-reader summary. */
export function KpiCard({
  icon: Icon,
  label,
  display,
  kpi,
  summary,
}: {
  icon: LucideIcon;
  label: string;
  display: string;
  kpi: KPIValue;
  summary: string;
}) {
  return (
    <Card>
      <CardContent className="flex items-start gap-3 pt-4">
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-cream-100 text-espresso-600"
          aria-hidden
        >
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="type-status text-muted">{label}</p>
          <p className="type-price mt-0.5 truncate text-2xl" aria-live="polite">
            {display}
          </p>
          <div className="mt-1.5">
            <ComparisonBadge deltaPct={kpi.deltaPct} label={label} />
          </div>
          <span className="sr-only">{summary}</span>
        </div>
      </CardContent>
    </Card>
  );
}
