import { AlarmClockCheck, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import type { DelayState } from "../../types/kitchen";

/* Delay emphasis with icon + text (never color alone). Renders nothing when
   the ticket is on pace. */
export function DelayBadge({ state, children }: { state: DelayState; children?: ReactNode }) {
  if (state === "ok") return null;
  const delayed = state === "delayed";
  return (
    <span
      role="status"
      className={
        delayed
          ? "type-status inline-flex items-center gap-1 rounded-full bg-error px-2.5 py-1 text-white"
          : "type-status inline-flex items-center gap-1 rounded-full bg-warning-bg px-2.5 py-1 text-warning"
      }
    >
      {delayed ? (
        <TriangleAlert className="size-3.5" aria-hidden />
      ) : (
        <AlarmClockCheck className="size-3.5" aria-hidden />
      )}
      {delayed ? "Delayed" : "Approaching delay"}
      {children}
    </span>
  );
}
