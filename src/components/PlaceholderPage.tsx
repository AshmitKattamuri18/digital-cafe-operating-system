import type { LucideIcon } from "lucide-react";
import { Badge } from "./ui/Badge";
import { Card, CardContent } from "./ui/Card";
import { PageHeader } from "./ui/PageHeader";

interface PlaceholderPageProps {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  phaseNote?: string;
  preview?: React.ReactNode;
}

/* Shared shell for every Phase 1 placeholder route. Phase 2 replaces the
   `preview` slot with real functionality — no route restructuring needed. */
export function PlaceholderPage({ icon: Icon, title, subtitle, phaseNote, preview }: PlaceholderPageProps) {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={title} subtitle={subtitle} actions={<Badge variant="secondary">Phase 1 · Preview</Badge>} />
      {preview}
      <Card>
        <CardContent className="flex items-start gap-4 pt-5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-cream-100 text-espresso-600">
            <Icon className="size-5" aria-hidden />
          </span>
          <div>
            <p className="type-card-title">Coming in Phase 2</p>
            <p className="type-body mt-1 text-muted">
              {phaseNote ??
                "Interactive functionality for this screen lands in the next phase. The layout, navigation and design tokens are already in place."}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
