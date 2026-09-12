import { useEffect, useState } from "react";
import { Clock, Minus, Plus, ShoppingBag } from "lucide-react";
import type { MenuItem } from "../../types";
import { formatINR } from "../../lib/utils";
import { MAX_QTY_PER_LINE } from "../../lib/cart";
import { useCart } from "../../store/cart";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Drawer } from "../ui/Drawer";
import { FoodImage, VegMark } from "./FoodCard";

interface FoodDetailsSheetProps {
  item: MenuItem | null;
  onClose: () => void;
}

/* Bottom-sheet item details (reuses the Phase 1 Drawer). Phase 3 adds
   quantity, special instructions and add-to-cart for available items. */
export function FoodDetailsSheet({ item, onClose }: FoodDetailsSheetProps) {
  const { addItem } = useCart();
  const [quantity, setQuantity] = useState(1);
  const [instructions, setInstructions] = useState("");

  useEffect(() => {
    setQuantity(1);
    setInstructions("");
  }, [item?.id]);

  const handleAdd = () => {
    if (!item) return;
    addItem(item, quantity, instructions);
    onClose();
  };

  return (
    <Drawer open={item !== null} onClose={onClose} title={item?.name ?? "Item details"} side="bottom">
      {item && (
        <div className="mx-auto flex w-full max-w-lg flex-col gap-4 pb-2">
          <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl bg-cream-100">
            <FoodImage item={item} sizes="(max-width: 640px) 100vw, 512px" eager />
            {item.badge && (
              <Badge variant="secondary" className="absolute top-3 left-3 shadow-sm">
                {item.badge}
              </Badge>
            )}
          </div>

          <div>
            <div className="flex items-start gap-2">
              <VegMark dietary={item.dietary} className="mt-1 size-5" />
              <h3 className="type-section-heading flex-1 text-xl">{item.name}</h3>
            </div>
            <p className="type-body mt-1.5 text-muted">{item.description}</p>
          </div>

          <dl className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-background px-3 py-2.5 text-center">
              <dt className="type-caption">Price</dt>
              <dd className="type-price mt-0.5">{formatINR(item.price)}</dd>
            </div>
            <div className="rounded-xl bg-background px-3 py-2.5 text-center">
              <dt className="type-caption">Prep time</dt>
              <dd className="type-price mt-0.5 inline-flex items-center gap-1">
                <Clock className="size-3.5" aria-hidden />
                {item.prepTimeMins} min
              </dd>
            </div>
            <div className="rounded-xl bg-background px-3 py-2.5 text-center">
              <dt className="type-caption">Status</dt>
              <dd className="mt-0.5">
                <Badge variant={item.isAvailable ? "success" : "error"}>
                  {item.isAvailable ? "Available" : "Sold out"}
                </Badge>
              </dd>
            </div>
          </dl>

          {item.isAvailable ? (
            <>
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-border px-4 py-3">
                <span id="detail-qty-label" className="type-label">
                  Quantity
                </span>
                <div className="flex items-center gap-3" role="group" aria-labelledby="detail-qty-label">
                  <button
                    type="button"
                    aria-label={`Decrease quantity for ${item.name}`}
                    disabled={quantity <= 1}
                    onClick={() => {
                      setQuantity((q) => Math.max(q - 1, 1));
                    }}
                    className="flex size-9 items-center justify-center rounded-xl border border-border transition-colors hover:bg-cream-100 disabled:opacity-40"
                  >
                    <Minus className="size-4" aria-hidden />
                  </button>
                  <span
                    aria-live="polite"
                    aria-label={`${String(quantity)} selected`}
                    className="type-price min-w-6 text-center text-lg"
                  >
                    {quantity}
                  </span>
                  <button
                    type="button"
                    aria-label={`Increase quantity for ${item.name}`}
                    disabled={quantity >= MAX_QTY_PER_LINE}
                    onClick={() => {
                      setQuantity((q) => Math.min(q + 1, MAX_QTY_PER_LINE));
                    }}
                    className="flex size-9 items-center justify-center rounded-xl border border-border transition-colors hover:bg-cream-100 disabled:opacity-40"
                  >
                    <Plus className="size-4" aria-hidden />
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="detail-instructions" className="type-label">
                  Special instructions <span className="font-normal text-muted">(optional)</span>
                </label>
                <input
                  id="detail-instructions"
                  type="text"
                  value={instructions}
                  maxLength={200}
                  onChange={(e) => {
                    setInstructions(e.target.value);
                  }}
                  placeholder="Less spicy, no onion, extra cheese…"
                  autoComplete="off"
                  className="h-11 w-full rounded-xl border border-border bg-card px-3.5 text-[0.9375rem] placeholder:text-muted/70 hover:border-espresso-500/60"
                />
              </div>

              <Button variant="primary" size="lg" onClick={handleAdd} className="w-full">
                <ShoppingBag className="size-4" aria-hidden />
                Add to cart · {formatINR(item.price * quantity)}
              </Button>
            </>
          ) : (
            <p className="type-caption rounded-xl bg-cream-100 px-3.5 py-2.5">
              This plate is sold out right now, but it stays on the menu so you know what to try next time.
            </p>
          )}
        </div>
      )}
    </Drawer>
  );
}
