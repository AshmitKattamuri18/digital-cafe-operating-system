import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TrendPoint } from "../../types/analytics";
import { AXIS_TICK, CARAMEL, ChartTooltip, FAINT, GRID_STROKE } from "./ChartTooltip";
import { formatInt } from "./format";

export function OrdersChart({ data }: { data: TrendPoint[] }) {
  return (
    <div role="img" aria-label={`Orders trend, ${String(data.length)} days`}>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2}>
          <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={{ stroke: GRID_STROKE }}
            interval="preserveStartEnd"
            minTickGap={36}
          />
          <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={40} allowDecimals={false} />
          <Tooltip
            content={<ChartTooltip format={(v) => `${formatInt(v)} orders`} />}
            cursor={{ fill: FAINT, opacity: 0.5 }}
          />
          <Bar dataKey="prevOrders" name="Previous" fill={FAINT} radius={[3, 3, 0, 0]} />
          <Bar dataKey="orders" name="Orders" fill={CARAMEL} radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
