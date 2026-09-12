import { Minus, Plus, Trash2 } from "lucide-react";
import type { CartItem } from "../../types";
import { formatINR } from "../../lib/utils";
import { MAX_QTY_PER_LINE, lineTotal } from "../../lib/cart";
import { useCart } from "../../store/cart";
import { FoodImage, VegMark } from "./FoodCard";

interface CartLineProps {
  line: CartItem;
}

/* One editable cart row: stepper, per-line instructions, live line total. */
export function CartLine({ line }: CartLineProps) {
  const { increment, decrement, removeLine, setInstructions } = useCart();

  return (
    <article
      aria-label={`${String(line.quantity)} × ${line.name}`}
      className="flex gap-3 rounded-2xl border border-border bg-card p-3"
    >
      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-cream-100">
        <FoodImage item={line} sizes="80px" />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-1.5">
            <VegMark dietary={line.dietary} className="mt-0.5" />
            <div className="min-w-0">
              <h3 className="type-card-title truncate">{line.name}</h3>
              <p className="type-caption">{formatINR(line.price)} each</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              removeLine(line.lineId);
            }}
            aria-label={`Remove ${line.name} from cart`}
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-error-bg hover:text-error"
          >
            <Trash2 className="size-4" aria-hidden />
          </button>
        </div>

        <div>
          <label htmlFor={`instr-${line.lineId}`} className="sr-only">
            Special instructions for {line.name}
          </label>
          <input
            id={`instr-${line.lineId}`}
            type="text"
            value={line.specialInstructions}
            maxLength={200}
            onChange={(e) => {
              setInstructions(line.lineId, e.target.value);
            }}
            placeholder="Special instructions — e.g. less spicy"
            autoComplete="off"
            className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-[0.8125rem] placeholder:text-muted/70 hover:border-espresso-500/60"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5" role="group" aria-label={`Quantity for ${line.name}`}>
            <button
              type="button"
              aria-label={`Decrease quantity for ${line.name}`}
              disabled={line.quantity <= 1}
              onClick={() => {
                decrement(line.lineId);
              }}
              className="flex size-8 items-center justify-center rounded-lg border border-border transition-colors hover:bg-cream-100 disabled:opacity-40"
            >
              <Minus className="size-4" aria-hidden />
            </button>
            <span aria-live="polite" className="type-price min-w-5 text-center tabular-nums">
              {line.quantity}
            </span>
            <button
              type="button"
              aria-label={`Increase quantity for ${line.name}`}
              disabled={line.quantity >= MAX_QTY_PER_LINE}
              onClick={() => {
                increment(line.lineId);
              }}
              className="flex size-8 items-center justify-center rounded-lg border border-border transition-colors hover:bg-cream-100 disabled:opacity-40"
            >
              <Plus className="size-4" aria-hidden />
            </button>
          </div>
          <span aria-live="polite" className="type-price">
            {formatINR(lineTotal(line))}
          </span>
        </div>
      </div>
    </article>
  );
}
