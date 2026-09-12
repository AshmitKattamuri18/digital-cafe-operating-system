/* Shared chart tooltip in café theme. Loose payload typing matches what
   Recharts injects; every value is formatted before display. */

interface TipEntry {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string | number;
}

export function ChartTooltip({
  active,
  payload,
  label,
  format,
}: {
  active?: boolean;
  payload?: TipEntry[];
  label?: string;
  format: (value: number, name: string) => string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl border border-border bg-card px-3 py-2 shadow-lg">
      {label !== undefined && label !== "" && <p className="type-label mb-1">{label}</p>}
      {payload.map((p, i) => {
        const v = typeof p.value === "number" ? p.value : Number(p.value ?? 0);
        return (
          <p key={i} className="type-caption flex items-center gap-1.5">
            <span
              aria-hidden
              className="size-2 rounded-full"
              style={{ background: p.color ?? "var(--color-espresso-700)" }}
            />
            {p.name}: <strong>{format(v, p.name ?? "")}</strong>
          </p>
        );
      })}
    </div>
  );
}

export const AXIS_TICK = { fontSize: 11, fill: "var(--color-muted)" } as const;
export const GRID_STROKE = "var(--color-border)";
export const ESPRESSO = "#4a2f1b";
export const CARAMEL = "#d98e1b";
export const FAINT = "#e9ddc4";
