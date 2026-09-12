import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TrendPoint } from "../../types/analytics";
import { AXIS_TICK, ChartTooltip, ESPRESSO, FAINT, GRID_STROKE } from "./ChartTooltip";
import { formatINR, formatINRCompact } from "./format";

export function RevenueChart({ data }: { data: TrendPoint[] }) {
  return (
    <div
      role="img"
      aria-label={`Revenue trend, ${String(data.length)} days, total ${formatINR(data.reduce((n, p) => n + p.revenue, 0))}`}
    >
      <ResponsiveContainer width="100%" height={260}>
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={ESPRESSO} stopOpacity={0.28} />
              <stop offset="100%" stopColor={ESPRESSO} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={{ stroke: GRID_STROKE }}
            interval="preserveStartEnd"
            minTickGap={36}
          />
          <YAxis
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v: number) => formatINRCompact(v)}
            width={56}
          />
          <Tooltip content={<ChartTooltip format={(v) => formatINR(v)} />} />
          <Area
            type="monotone"
            dataKey="prevRevenue"
            name="Previous"
            stroke={FAINT}
            strokeDasharray="4 4"
            fill="none"
            strokeWidth={1.5}
          />
          <Area
            type="monotone"
            dataKey="revenue"
            name="Revenue"
            stroke={ESPRESSO}
            strokeWidth={2.5}
            fill="url(#revFill)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
