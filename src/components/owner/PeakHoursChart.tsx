import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { PeakHour } from "../../types/analytics";
import { AXIS_TICK, CARAMEL, ChartTooltip, ESPRESSO, GRID_STROKE } from "./ChartTooltip";
import { formatInt } from "./format";

export function PeakHoursChart({ data, peakHour }: { data: PeakHour[]; peakHour: PeakHour | null }) {
  return (
    <div role="img" aria-label={peakHour ? `Order volume by hour, peak at ${peakHour.label}` : "Order volume by hour"}>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: GRID_STROKE }} interval={1} />
          <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={36} allowDecimals={false} />
          <Tooltip
            content={<ChartTooltip format={(v) => `${formatInt(v)} orders`} />}
            cursor={{ fill: "#e9ddc4", opacity: 0.4 }}
          />
          <Bar dataKey="orders" name="Orders" fill={CARAMEL} radius={[3, 3, 0, 0]} />
          {peakHour && (
            <ReferenceLine
              x={peakHour.label}
              stroke={ESPRESSO}
              strokeDasharray="4 3"
              label={{ value: "Peak", fontSize: 11, fill: ESPRESSO, position: "top" }}
            />
          )}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
