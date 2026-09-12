import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { CategorySales } from "../../types/analytics";
import { AXIS_TICK, ChartTooltip, ESPRESSO, GRID_STROKE } from "./ChartTooltip";
import { formatINR, formatINRCompact } from "./format";

export function CategoryChart({ data }: { data: CategorySales[] }) {
  return (
    <div role="img" aria-label={`Sales by category, led by ${data[0]?.categoryName ?? "none"}`}>
      <ResponsiveContainer width="100%" height={Math.max(200, data.length * 40)}>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, bottom: 0, left: 8 }}>
          <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" horizontal={false} />
          <XAxis
            type="number"
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v: number) => formatINRCompact(v)}
          />
          <YAxis type="category" dataKey="categoryName" tick={AXIS_TICK} tickLine={false} axisLine={false} width={92} />
          <Tooltip
            content={<ChartTooltip format={(v, name) => (name === "Revenue" ? formatINR(v) : String(v))} />}
            cursor={{ fill: "#e9ddc4", opacity: 0.4 }}
          />
          <Bar dataKey="revenue" name="Revenue" fill={ESPRESSO} radius={[0, 6, 6, 0]} barSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
