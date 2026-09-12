/* Centralized food-cost math. Margin is always derived — never stored or
   edited directly. Null when inputs are missing (renders "N/A", never NaN). */

export function marginPct(price: number, foodCost: number | undefined): number | null {
  if (!Number.isFinite(price) || price <= 0) return null;
  if (foodCost === undefined || !Number.isFinite(foodCost) || foodCost < 0) return null;
  return ((price - foodCost) / price) * 100;
}

export function marginAbs(price: number, foodCost: number | undefined): number | null {
  if (!Number.isFinite(price) || price <= 0) return null;
  if (foodCost === undefined || !Number.isFinite(foodCost) || foodCost < 0) return null;
  return price - foodCost;
}
