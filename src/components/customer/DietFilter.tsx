import { cn } from "../../lib/utils";

export type DietFilterValue = "all" | "veg" | "non_veg";

const options: Array<{ value: DietFilterValue; label: string }> = [
  { value: "all", label: "All" },
  { value: "veg", label: "Veg" },
  { value: "non_veg", label: "Non-Veg" },
];

interface DietFilterProps {
  value: DietFilterValue;
  onChange: (value: DietFilterValue) => void;
}

/* Veg / Non-Veg segmented control. "Veg" matches veg + vegan + egg plates;
   "Non-Veg" matches non_veg plates only. */
export function DietFilter({ value, onChange }: DietFilterProps) {
  return (
    <div role="group" aria-label="Dietary preference" className="flex rounded-2xl bg-cream-100 p-1">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => {
              onChange(o.value);
            }}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[0.8125rem] font-semibold transition-all",
              active ? "bg-card text-espresso-800 shadow-sm" : "text-muted hover:text-foreground",
            )}
          >
            {o.value !== "all" && (
              <span
                aria-hidden
                className={cn(
                  "flex size-3.5 items-center justify-center rounded border-2",
                  o.value === "veg" ? "border-success text-success" : "border-error text-error",
                )}
              >
                <span className="size-1 rounded-full bg-current" />
              </span>
            )}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
