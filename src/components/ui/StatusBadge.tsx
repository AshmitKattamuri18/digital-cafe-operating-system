import type { OrderStatus, TableStatus, WaiterRequestStatus } from "../../types";
import { Badge } from "./Badge";

type StatusInput = OrderStatus | TableStatus | WaiterRequestStatus | "open" | "paid" | "issued" | "active";

const statusVariant: Record<
  StatusInput,
  "success" | "warning" | "error" | "info" | "default" | "secondary" | "primary"
> = {
  available: "success",
  active: "success",
  served: "success",
  ready: "success",
  resolved: "success",
  paid: "success",
  occupied: "info",
  confirmed: "info",
  preparing: "info",
  acknowledged: "info",
  issued: "info",
  reserved: "secondary",
  placed: "secondary",
  open: "secondary",
  billed: "secondary",
  needs_cleanup: "warning",
  closed: "default",
  cancelled: "error",
};

function pretty(status: string): string {
  return status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function StatusBadge({ status, variant, className }: { status: string; variant?: 'default' | 'secondary' | 'outline' | 'outlineLight' | 'success' | 'warning' | 'error' | 'info' | 'primary' | null; className?: string }) {
  const resolved = variant === 'outlineLight' ? 'outline' : variant;
  return (
    <Badge variant={resolved ?? statusVariant[status as StatusInput] ?? "default"} className={className}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {pretty(status)}
    </Badge>
  );
}
