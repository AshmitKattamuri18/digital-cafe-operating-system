import * as React from "react";
import { X } from "lucide-react";
import { cn } from "../../lib/utils";

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  side?: "right" | "bottom";
}

export function Drawer({ open, onClose, title, children, side = "right" }: DrawerProps) {
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;
  const isBottom = side === "bottom";
  return (
    <div className="fixed inset-0 z-50 bg-espresso-900/50 backdrop-blur-[2px]" onClick={onClose} role="presentation">
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => {
          e.stopPropagation();
        }}
        className={cn(
          "absolute flex flex-col bg-card shadow-[0_8px_32px_-8px_rgb(42_25_11/0.25)]",
          isBottom
            ? "right-0 bottom-0 left-0 max-h-[85svh] rounded-t-3xl border-t border-border"
            : "top-0 right-0 bottom-0 w-full max-w-sm border-l border-border",
        )}
      >
        <div className="flex items-center justify-between gap-4 border-b border-border p-4">
          <h2 className="type-card-title">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="rounded-lg p-1.5 text-muted transition-colors hover:bg-cream-100 hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
      </aside>
    </div>
  );
}
