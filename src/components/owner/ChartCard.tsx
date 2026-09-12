import type { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/Card";
import { EmptyState } from "../ui/States";
import { Info } from "lucide-react";

/* Section shell: title, optional action, chart summary for screen readers,
   and a built-in empty state so charts never render broken. */
export function ChartCard({
  title,
  subtitle,
  action,
  summary,
  empty,
  emptyTitle = "No data for this period",
  emptyMessage = "Try a different date range.",
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  summary?: string;
  empty?: boolean;
  emptyTitle?: string;
  emptyMessage?: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="type-section-heading">{title}</CardTitle>
            {subtitle && <p className="type-caption mt-0.5">{subtitle}</p>}
          </div>
          {action}
        </div>
      </CardHeader>
      <CardContent>
        {summary && <p className="sr-only">{summary}</p>}
        {empty ? <EmptyState icon={Info} title={emptyTitle} message={emptyMessage} /> : children}
      </CardContent>
    </Card>
  );
}
