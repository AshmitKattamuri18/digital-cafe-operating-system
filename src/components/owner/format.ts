import { formatINR as baseINR } from "../../lib/utils";

/* Owner analytics formatting. Base INR comes from the shared util. */

export { baseINR as formatINR };

const inr2 = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatINR2(value: number): string {
  return inr2.format(value);
}

/** Compact axis/caption form: ₹84.5K, ₹1.24L, ₹8,450. */
export function formatINRCompact(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 100_000) {
    const l = value / 100_000;
    return `₹${String(Number(l.toFixed(l >= 10 ? 1 : 2)))}L`;
  }
  if (abs >= 1_000) {
    const k = value / 1_000;
    return `₹${String(Number(k.toFixed(k >= 10 ? 1 : 2)))}K`;
  }
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

export function formatInt(value: number): string {
  return Math.round(value).toLocaleString("en-IN");
}

export function formatDelta(deltaPct: number | null): string {
  if (deltaPct === null) return "N/A";
  const sign = deltaPct > 0 ? "+" : deltaPct < 0 ? "−" : "";
  return `${sign}${Math.abs(deltaPct).toFixed(1)}%`;
}
