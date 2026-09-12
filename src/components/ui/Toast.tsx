import * as React from "react";
import { CheckCircle2, Info, TriangleAlert, X, XCircle } from "lucide-react";
import { cn } from "../../lib/utils";

type ToastKind = "success" | "error" | "info" | "warning";

interface ToastItem {
  id: number;
  kind: ToastKind;
  title: string;
  message?: string;
}

interface ToastContextValue {
  notify: (kind: ToastKind, title: string, message?: string) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = React.useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}

const icons: Record<ToastKind, typeof Info> = {
  success: CheckCircle2,
  error: XCircle,
  warning: TriangleAlert,
  info: Info,
};

const bar: Record<ToastKind, string> = {
  success: "bg-success",
  error: "bg-error",
  warning: "bg-warning",
  info: "bg-info",
};

let nextId = 1;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);

  const notify = React.useCallback((kind: ToastKind, title: string, message?: string) => {
    const id = nextId++;
    setToasts((t) => [...t, { id, kind, title, message }]);
    window.setTimeout(() => {
      setToasts((t) => t.filter((x) => x.id !== id));
    }, 4200);
  }, []);

  const dismiss = (id: number) => {
    setToasts((t) => t.filter((x) => x.id !== id));
  };

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 sm:items-end sm:pr-6"
      >
        {toasts.map((t) => {
          const Icon = icons[t.kind];
          return (
            <div
              key={t.id}
              role="status"
              className="pointer-events-auto flex w-full max-w-sm items-start gap-3 overflow-hidden rounded-xl border border-border bg-card p-3 shadow-[0_8px_32px_-8px_rgb(42_25_11/0.25)]"
            >
              <span aria-hidden className={cn("mt-0.5 h-8 w-1 shrink-0 rounded-full", bar[t.kind])} />
              <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-espresso-700" />
              <div className="min-w-0 flex-1">
                <p className="text-[0.875rem] font-semibold">{t.title}</p>
                {t.message && <p className="type-caption mt-0.5">{t.message}</p>}
              </div>
              <button
                type="button"
                onClick={() => {
                  dismiss(t.id);
                }}
                aria-label="Dismiss notification"
                className="rounded-md p-1 text-muted hover:bg-cream-100 hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
