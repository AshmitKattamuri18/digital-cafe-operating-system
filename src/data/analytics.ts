import { menuCategories, menuItems } from "./menu";
import type { SaleLine } from "../types/analytics";

/* Deterministic mock transactions: 60 days of order lines generated from the
   REAL menu catalogue with a seeded PRNG, so every render computes identical
   numbers. Weekend lift + gentle growth trend keep charts lifelike. */

export const TOTAL_TABLES = 20;
const DAYS = 60;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CATEGORY_WEIGHT: Record<string, number> = {
  pizza: 5,
  coffee: 5,
  burgers: 4,
  pasta: 3.5,
  shakes: 3,
  desserts: 3,
  sandwiches: 2.5,
  starters: 2,
};

/** 8:00–22:00 weights — lunch + dinner peaks. Index 0 = 8 AM. */
const HOUR_WEIGHT = [2, 3, 4, 6, 9, 12, 10, 7, 5, 6, 9, 12, 10, 6, 3];

function pickWeighted<T>(rand: () => number, entries: Array<{ value: T; weight: number }>): T {
  const total = entries.reduce((n, e) => n + e.weight, 0);
  let roll = rand() * total;
  for (const e of entries) {
    roll -= e.weight;
    if (roll <= 0) return e.value;
  }
  return entries[entries.length - 1].value;
}

const catName = (id: string): string => menuCategories.find((c) => c.id === id)?.name ?? id;

function startOfDay(d: Date): Date {
  const c = new Date(d);
  c.setHours(0, 0, 0, 0);
  return c;
}

function dayKey(d: Date): string {
  return `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function buildTransactions(now: Date): SaleLine[] {
  const lines: SaleLine[] = [];
  const today = startOfDay(now);
  let orderSeq = 4100;

  const weightedItems = menuItems
    .filter((m) => m.isAvailable)
    .map((m, i) => ({
      value: m,
      weight: (CATEGORY_WEIGHT[m.categoryId] ?? 2) * (1 + (menuItems.length - i) / menuItems.length),
    }));
  const hourEntries = HOUR_WEIGHT.map((weight, i) => ({ value: 8 + i, weight }));

  for (let back = DAYS - 1; back >= 0; back--) {
    const day = new Date(today.getTime() - back * 86_400_000);
    const rand = mulberry32(0xcafe + back * 7919);
    const weekday = day.getDay();
    const weekend = weekday === 0 || weekday === 6;
    const growth = 1 + ((DAYS - 1 - back) / DAYS) * 0.25;
    const orderCount = Math.round((86 + rand() * 22) * (weekend ? 1.35 : 1) * growth);
    const isToday = back === 0;
    const nowHour = now.getHours() + now.getMinutes() / 60;

    for (let o = 0; o < orderCount; o++) {
      orderSeq += 1;
      const hour = pickWeighted(rand, hourEntries);
      if (isToday && hour > nowHour) continue;
      const minute = Math.floor(rand() * 60);
      const ts = new Date(day.getTime() + hour * 3_600_000 + minute * 60_000);
      const table = String(1 + Math.floor(rand() * TOTAL_TABLES)).padStart(2, "0");
      const lineCount = 1 + Math.floor(rand() * rand() * 4);
      for (let l = 0; l < lineCount; l++) {
        const item = pickWeighted(rand, weightedItems);
        lines.push({
          orderId: `ord-${String(orderSeq)}`,
          tableDisplay: table,
          menuItemId: item.id,
          itemName: item.name,
          categoryId: item.categoryId,
          categoryName: catName(item.categoryId),
          unitPrice: item.price,
          quantity: 1 + Math.floor(rand() * 3),
          day: dayKey(day),
          hour,
          timestamp: ts.toISOString(),
          status: "paid",
        });
      }
    }
  }

  // Today's tail: a few in-flight (unpaid) orders for the status overview.
  const tailStatuses = ["preparing", "ready", "served", "preparing", "ready"] as const;
  tailStatuses.forEach((status, i) => {
    const item = weightedItems[(i * 7) % weightedItems.length].value;
    const ts = new Date(now.getTime() - (i + 1) * 9 * 60_000);
    orderSeq += 1;
    lines.push({
      orderId: `ord-${String(orderSeq)}`,
      tableDisplay: String(3 + i * 2).padStart(2, "0"),
      menuItemId: item.id,
      itemName: item.name,
      categoryId: item.categoryId,
      categoryName: catName(item.categoryId),
      unitPrice: item.price,
      quantity: 1 + (i % 2),
      day: dayKey(today),
      hour: ts.getHours(),
      timestamp: ts.toISOString(),
      status,
    });
  });

  return lines;
}

/** Generated once per load; stable for the whole session. */
export const saleLines: SaleLine[] = buildTransactions(new Date());
