import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "../../lib/utils";

interface DropdownProps {
  trigger: React.ReactNode;
  label: string;
  children: React.ReactNode;
  align?: "left" | "right";
}

export function Dropdown({ trigger, label, children, align = "right" }: DropdownProps) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={() => {
          setOpen((v) => !v);
        }}
        className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-[0.875rem] font-medium shadow-xs transition-colors hover:border-espresso-500/60"
      >
        {trigger}
        <ChevronDown aria-hidden className={cn("size-4 text-muted transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div
          role="menu"
          aria-label={label}
          className={cn(
            "absolute z-40 mt-2 min-w-44 rounded-xl border border-border bg-card p-1.5 shadow-[0_8px_32px_-8px_rgb(42_25_11/0.25)]",
            align === "right" ? "right-0" : "left-0",
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
}

export function DropdownItem({
  children,
  onSelect,
  destructive = false,
}: {
  children: React.ReactNode;
  onSelect?: () => void;
  destructive?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onSelect}
      className={cn(
        "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[0.875rem] transition-colors hover:bg-cream-100",
        destructive ? "text-error" : "text-foreground",
      )}
    >
      {children}
    </button>
  );
}
