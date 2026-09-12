import { FlaskConical, Plus, RotateCcw, TimerOff, UtensilsCrossed } from "lucide-react";
import { Button } from "../ui/Button";

interface KitchenDemoControlsProps {
  onNewOrder: () => void;
  onNewRequest: () => void;
  onReset: () => void;
}

/* Clearly-labeled demo seam: simulated arrivals and resets. Production
   actions never live in this panel. */
export function KitchenDemoControls({ onNewOrder, onNewRequest, onReset }: KitchenDemoControlsProps) {
  return (
    <section
      aria-label="Demo controls"
      className="rounded-2xl border-2 border-dashed border-warning/50 bg-warning-bg/30 p-4"
    >
      <p className="type-label flex items-center gap-1.5">
        <FlaskConical className="size-4" aria-hidden />
        Demo controls — simulated kitchen feed
      </p>
      <p className="type-caption mt-1">
        No backend or WebSocket is connected. These buttons inject local mock events a socket feed will replace.
      </p>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Button variant="outline" size="md" onClick={onNewOrder} className="w-full bg-card">
          <Plus className="size-4" aria-hidden />
          Simulate new order
        </Button>
        <Button variant="outline" size="md" onClick={onNewRequest} className="w-full bg-card">
          <UtensilsCrossed className="size-4" aria-hidden />
          Simulate request
        </Button>
        <Button variant="ghost" size="md" onClick={onReset} className="w-full">
          <RotateCcw className="size-4" aria-hidden />
          Reset demo data
        </Button>
      </div>
      <p className="type-caption mt-2 inline-flex items-center gap-1">
        <TimerOff className="size-3.5" aria-hidden />
        Per-ticket delay simulation sits on each preparing card.
      </p>
    </section>
  );
}
