import type { MenuItem } from "../../types";
import { FoodCard } from "./FoodCard";

interface FoodGridProps {
  items: MenuItem[];
  onDetails: (item: MenuItem) => void;
}

/* Responsive menu grid: 2 columns on phones, 3 on tablet, 4 on desktop. */
export function FoodGrid({ items, onDetails }: FoodGridProps) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-4">
      {items.map((item) => (
        <FoodCard key={item.id} item={item} onDetails={onDetails} />
      ))}
    </div>
  );
}
