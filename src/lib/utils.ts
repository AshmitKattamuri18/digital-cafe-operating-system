import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

/** "12 Sep 2026" — the one date shape used across customer, kitchen, owner. */
export function formatDate(value: Date | string | number): string {
  const d = value instanceof Date ? value : new Date(value);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/** "12:42 PM" — pairs with formatDate for timestamps. */
export function formatTime(value: Date | string | number): string {
  const d = value instanceof Date ? value : new Date(value);
  return d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

/** "Fri, 12 Sep" — compact header/day label. */
export function formatDay(value: Date | string | number): string {
  const d = value instanceof Date ? value : new Date(value);
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}
