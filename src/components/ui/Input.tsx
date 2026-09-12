import * as React from "react";
import { cn } from "../../lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, id, label, hint, error, ...props }, ref) => {
    const inputId = React.useId();
    const resolvedId = id ?? inputId;
    const hintId = hint ? `${resolvedId}-hint` : undefined;
    const errorId = error ? `${resolvedId}-error` : undefined;
    return (
      <div className="flex w-full flex-col gap-1.5">
        {label && (
          <label htmlFor={resolvedId} className="type-label text-foreground">
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={resolvedId}
          aria-invalid={Boolean(error)}
          aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
          className={cn(
            "h-10 w-full rounded-xl border bg-card px-3 text-[0.9375rem] text-foreground placeholder:text-muted/70 shadow-xs transition-colors",
            error ? "border-error" : "border-border hover:border-espresso-500/60",
            className,
          )}
          {...props}
        />
        {hint && !error && (
          <p id={hintId} className="type-caption">
            {hint}
          </p>
        )}
        {error && (
          <p id={errorId} role="alert" className="text-[0.8125rem] font-medium text-error">
            {error}
          </p>
        )}
      </div>
    );
  },
);
Input.displayName = "Input";
