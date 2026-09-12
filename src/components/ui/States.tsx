import type { LucideIcon } from "lucide-react";
import { Coffee } from "lucide-react";
import { Button } from "./Button";

interface StateProps {
  icon?: LucideIcon;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

function StateShell({ icon: Icon = Coffee, title, message, actionLabel, onAction }: StateProps) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border bg-card/60 px-6 py-12 text-center">
      <span className="flex size-12 items-center justify-center rounded-2xl bg-cream-100 text-espresso-600">
        <Icon className="size-6" aria-hidden />
      </span>
      <h3 className="type-card-title mt-2">{title}</h3>
      <p className="type-caption max-w-sm">{message}</p>
      {actionLabel && onAction && (
        <Button variant="outline" size="sm" onClick={onAction} className="mt-3">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function EmptyState(props: StateProps) {
  return <StateShell {...props} />;
}

export function ErrorState({ onRetry, ...props }: StateProps & { onRetry?: () => void }) {
  return (
    <div role="alert">
      <StateShell
        {...props}
        actionLabel={onRetry ? (props.actionLabel ?? "Try again") : props.actionLabel}
        onAction={onRetry ?? props.onAction}
      />
    </div>
  );
}
