import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "../../lib/utils";

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "children"> {
  label?: string;
  options: SelectOption[];
  placeholder?: string;
  error?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, id, label, options, placeholder, error, ...props }, ref) => {
    const fallbackId = React.useId();
    const resolvedId = id ?? fallbackId;
    return (
      <div className="flex w-full flex-col gap-1.5">
        {label && (
          <label htmlFor={resolvedId} className="type-label text-foreground">
            {label}
          </label>
        )}
        <div className="relative">
          <select
            ref={ref}
            id={resolvedId}
            aria-invalid={Boolean(error)}
            className={cn(
              "h-10 w-full appearance-none rounded-xl border bg-card pr-9 pl-3 text-[0.9375rem] text-foreground shadow-xs transition-colors",
              error ? "border-error" : "border-border hover:border-espresso-500/60",
              className,
            )}
            {...props}
          >
            {placeholder && <option value="">{placeholder}</option>}
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted"
          />
        </div>
        {error && (
          <p role="alert" className="text-[0.8125rem] font-medium text-error">
            {error}
          </p>
        )}
      </div>
    );
  },
);
Select.displayName = "Select";
