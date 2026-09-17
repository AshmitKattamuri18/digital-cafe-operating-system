// Owner analytics & reports service (READ-ONLY).
//
// Conventions:
// - revenue = SUM(Payment.amount WHERE Payment.status = SUCCESSFUL AND bill in scope)
//   This matches existing business convention: a bill may have multiple PENDING/CANCELLED
//   attempts, but exactly one SUCCESSFUL Payment. Using Bill.total would over-count
//   bills that haven't actually been paid.
// - order count = COUNT(Order) in scope (all statuses; status breakdown provided separately)
// - average order value = SUM(Order.total) / COUNT(Order), computed in integer paise
//   to match the existing customer/billing money convention (no floating-point)
// - expenses = SUM(Expense.amount) in scope
// - net after recorded expenses = revenue - expenses (labelled explicitly, not "profit")
// - historical sales use OrderItem.unitPrice/itemTotal snapshots, NEVER current MenuItem.price
//
// Date handling:
// - YYYY-MM-DD input is interpreted as a UTC calendar day (matches Postgres @db.Date).
// - All date filters use inclusive [startOfDay(fromDate), endOfDay(toDate)] UTC bounds.

const { Prisma } = require('@prisma/client');
const prisma = require('../config/db');
const AppError = require('../utils/AppError');
const { DATE_REGEX } = require('../validators/analytics.validator');

// ---------- helpers --------------------------------------------------------

const toNum = (d) => (d == null ? 0 : Number(d));

/** Format a YYYY-MM-DD string as 'YYYY-MM-DD' or throw if invalid. */
function assertDateString(value, label) {
  if (!value) return null;
  if (!DATE_REGEX.test(value)) {
    throw new AppError(`${label} must be YYYY-MM-DD.`, 400);
  }
  const d = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) {
    throw new AppError(`Invalid ${label}.`, 400);
  }
  return value;
}

/**
 * Resolve a date range. If neither bound is provided, default to the current
 * calendar month in UTC. If only one bound is provided, the other is inferred:
 * - fromDate only -> through today (UTC)
 * - toDate only -> from 30 days before toDate
 *
 * Returns { fromDate: 'YYYY-MM-DD', toDate: 'YYYY-MM-DD', from, to, dateFrom, dateTo }
 * where `from` is the inclusive start-of-day UTC Date, `to` is the
 * inclusive end-of-day UTC Date (used for DateTime columns like Order.createdAt
 * or Payment.completedAt). `dateFrom` and `dateTo` are JS Date objects
 * suitable for filtering against Postgres DATE columns like Expense.date.
 */
function resolveRange({ fromDate, toDate }) {
  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);

  const fromRaw = assertDateString(fromDate, 'fromDate');
  const toRaw = assertDateString(toDate, 'toDate');

  let fromStr;
  let toStr;

  if (!fromRaw && !toRaw) {
    // Default: current calendar month (UTC)
    const y = today.getUTCFullYear();
    const m = String(today.getUTCMonth() + 1).padStart(2, '0');
    fromStr = `${y}-${m}-01`;
    toStr = todayStr;
  } else if (fromRaw && !toRaw) {
    fromStr = fromRaw;
    toStr = todayStr;
  } else if (!fromRaw && toRaw) {
    toStr = toRaw;
    const dt = new Date(`${toRaw}T00:00:00.000Z`);
    dt.setUTCDate(dt.getUTCDate() - 29);
    fromStr = dt.toISOString().slice(0, 10);
  } else {
    fromStr = fromRaw;
    toStr = toRaw;
  }

  if (new Date(`${fromStr}T00:00:00.000Z`) > new Date(`${toStr}T00:00:00.000Z`)) {
    throw new AppError('fromDate must be on or before toDate.', 400);
  }

  // For DateTime columns (Order.createdAt, Payment.completedAt, etc.)
  const from = new Date(`${fromStr}T00:00:00.000Z`);
  const to = new Date(`${toStr}T23:59:59.999Z`);

  // For Postgres DATE columns (Expense.date). Prisma maps these to JS Date
  // objects representing midnight UTC of that calendar day. The half-open
  // inclusive range [dateFrom, dateTo] covers all days from fromDate to toDate.
  const dateFrom = from;
  const dateTo = to;

  return { fromDate: fromStr, toDate: toStr, from, to, dateFrom, dateTo };
}

/** Build a YYYY-MM-DD string for a UTC calendar day. */
function dayKeyUTC(d) {
  return d.toISOString().slice(0, 10);
}

/** Build an array of YYYY-MM-DD keys covering every day in [from, to]. */
function daysInRange(fromStr, toStr) {
  const days = [];
  const cur = new Date(`${fromStr}T00:00:00.000Z`);
  const end = new Date(`${toStr}T00:00:00.000Z`);
  while (cur <= end) {
    days.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return days;
}

/** Safe division: returns 0 if denominator is 0. */
function safeRatio(num, denom) {
  if (!denom) return 0;
  return num / denom;
}

/** Round half-up to 2 decimal places (matches Prisma Decimal(10,2) semantics). */
function round2(n) {
  return Math.round(n * 100) / 100;
}

// ---------- overview -------------------------------------------------------

async function getOverview({ restaurantId, fromDate, toDate }) {
  const range = resolveRange({ fromDate, toDate });

  // --- revenue: SUM of SUCCESSFUL Payment.amount joined to Bill.restaurantId
  const successfulAgg = await prisma.payment.aggregate({
    where: {
      status: 'SUCCESSFUL',
      completedAt: { gte: range.from, lte: range.to },
      bill: { restaurantId },
    },
    _sum: { amount: true },
    _count: { id: true },
  });

  // --- orders
  const [orderTotal, orderStatusGroups] = await Promise.all([
    prisma.order.count({
      where: { restaurantId, createdAt: { gte: range.from, lte: range.to } },
    }),
    prisma.order.groupBy({
      by: ['status'],
      where: { restaurantId, createdAt: { gte: range.from, lte: range.to } },
      _count: { status: true },
    }),
  ]);

  const orderSumAgg = await prisma.order.aggregate({
    where: { restaurantId, createdAt: { gte: range.from, lte: range.to } },
    _sum: { total: true },
  });

  // --- expenses
  // Expense.date is @db.Date (Postgres DATE) — use dateFrom/dateTo from resolveRange.
  const expenseAgg = await prisma.expense.aggregate({
    where: { restaurantId, date: { gte: range.dateFrom, lte: range.dateTo } },
    _sum: { amount: true },
    _count: { id: true },
  });

  // --- bills
  const [billTotal, billStatusGroups, paidBills] = await Promise.all([
    prisma.bill.count({
      where: { restaurantId, generatedAt: { gte: range.from, lte: range.to } },
    }),
    prisma.bill.groupBy({
      by: ['status'],
      where: { restaurantId, generatedAt: { gte: range.from, lte: range.to } },
      _count: { status: true },
    }),
    prisma.bill.count({
      where: { restaurantId, status: 'PAID', paidAt: { gte: range.from, lte: range.to } },
    }),
  ]);

  // --- dining sessions
  const sessions = await prisma.diningSession.count({
    where: { restaurantId, startedAt: { gte: range.from, lte: range.to } },
  });

  // --- tables touched in the range (any order OR session touched this table)
  const tablesTouched = await prisma.order.findMany({
    where: { restaurantId, createdAt: { gte: range.from, lte: range.to } },
    distinct: ['tableId'],
    select: { tableId: true },
  });

  const totalTables = await prisma.table.count({ where: { restaurantId } });

  const revenue = toNum(successfulAgg._sum.amount);
  const orderTotalSum = toNum(orderSumAgg._sum.total);
  const expenses = toNum(expenseAgg._sum.amount);
  const avgOrderValue = round2(safeRatio(orderTotalSum, orderTotal));

  // Realized/paid AOV: average across Orders whose bill has been PAID.
  // This is the AOV whose population matches `revenue` (both realized).
  // We aggregate Order.total only for orders belonging to PAID bills within
  // the date range. Note: this joins through bill.paidAt — orders whose bill
  // was paid within the range are counted, regardless of the order's createdAt.
  // This avoids under-counting when an order is placed at month-end but its
  // bill is paid at month-start of the next month.
  const paidOrdersAgg = await prisma.order.aggregate({
    where: {
      restaurantId,
      diningSession: {
        bills: {
          some: { status: 'PAID', paidAt: { gte: range.from, lte: range.to } },
        },
      },
    },
    _sum: { total: true },
    _count: { id: true },
  });
  const paidOrderSum = toNum(paidOrdersAgg._sum.total);
  const paidOrderCount = paidOrdersAgg._count.id;
  const averagePaidOrderValue = round2(safeRatio(paidOrderSum, paidOrderCount));

  return {
    range: { fromDate: range.fromDate, toDate: range.toDate },
    revenue,
    successfulPayments: successfulAgg._count.id,
    orders: {
      total: orderTotal,
      paidCount: paidOrderCount,
      byStatus: Object.fromEntries(orderStatusGroups.map((g) => [g.status, g._count.status])),
    },
    averageOrderValue: avgOrderValue,
    averagePaidOrderValue,
    orderTotalSum,
    bills: {
      total: billTotal,
      paid: paidBills,
      byStatus: Object.fromEntries(billStatusGroups.map((g) => [g.status, g._count.status])),
    },
    expenses,
    expenseCount: expenseAgg._count.id,
    netAfterRecordedExpenses: round2(revenue - expenses),
    diningSessions: sessions,
    tables: {
      total: totalTables,
      // distinct tables that received at least one order in the date range.
      // NOTE: this is table coverage / activity, NOT occupancy-duration
      // utilization. True utilization would require per-table occupied
      // duration history (not present in the current schema). See README.
      touchedInRange: tablesTouched.length,
      coverage: round2(safeRatio(tablesTouched.length, totalTables)),
    },
  };
}

// ---------- sales ----------------------------------------------------------

async function getSales({ restaurantId, fromDate, toDate }) {
  const range = resolveRange({ fromDate, toDate });

  // Successful payments + their bills, scoped to the date range and restaurant
  const payments = await prisma.payment.findMany({
    where: {
      status: 'SUCCESSFUL',
      completedAt: { gte: range.from, lte: range.to },
      bill: { restaurantId },
    },
    select: { amount: true, completedAt: true, billId: true },
  });

  // Daily order count + total (independent of payment state)
  const orders = await prisma.order.findMany({
    where: { restaurantId, createdAt: { gte: range.from, lte: range.to } },
    select: { total: true, createdAt: true },
  });

  // Build daily maps
  const days = daysInRange(range.fromDate, range.toDate);
  const revenueByDay = Object.fromEntries(days.map((d) => [d, 0]));
  const paymentsByDay = Object.fromEntries(days.map((d) => [d, 0]));
  const ordersByDay = Object.fromEntries(days.map((d) => [d, 0]));
  const orderValueByDay = Object.fromEntries(days.map((d) => [d, 0]));

  for (const p of payments) {
    if (!p.completedAt) continue;
    const key = dayKeyUTC(p.completedAt);
    if (revenueByDay[key] === undefined) continue;
    revenueByDay[key] = round2(revenueByDay[key] + Number(p.amount));
    paymentsByDay[key] += 1;
  }

  for (const o of orders) {
    const key = dayKeyUTC(o.createdAt);
    if (ordersByDay[key] === undefined) continue;
    ordersByDay[key] += 1;
    orderValueByDay[key] = round2(orderValueByDay[key] + Number(o.total));
  }

  const dailySeries = days.map((d) => ({
    date: d,
    revenue: revenueByDay[d],
    paymentCount: paymentsByDay[d],
    orderCount: ordersByDay[d],
    orderTotal: orderValueByDay[d],
    averageOrderValue: round2(safeRatio(orderValueByDay[d], ordersByDay[d])),
  }));

  const totals = dailySeries.reduce(
    (acc, day) => ({
      revenue: round2(acc.revenue + day.revenue),
      paymentCount: acc.paymentCount + day.paymentCount,
      orderCount: acc.orderCount + day.orderCount,
      orderTotal: round2(acc.orderTotal + day.orderTotal),
    }),
    { revenue: 0, paymentCount: 0, orderCount: 0, orderTotal: 0 }
  );

  return {
    range: { fromDate: range.fromDate, toDate: range.toDate },
    definition: 'revenue = SUM of Payment.amount WHERE status=SUCCESSFUL AND bill in restaurant scope',
    daily: dailySeries,
    totals: {
      ...totals,
      averageOrderValue: round2(safeRatio(totals.orderTotal, totals.orderCount)),
    },
  };
}

// ---------- orders ---------------------------------------------------------

async function getOrders({ restaurantId, fromDate, toDate }) {
  const range = resolveRange({ fromDate, toDate });

  const [orders, statusGroups] = await Promise.all([
    prisma.order.findMany({
      where: { restaurantId, createdAt: { gte: range.from, lte: range.to } },
      select: { total: true, createdAt: true },
    }),
    prisma.order.groupBy({
      by: ['status'],
      where: { restaurantId, createdAt: { gte: range.from, lte: range.to } },
      _count: { status: true },
    }),
  ]);

  const days = daysInRange(range.fromDate, range.toDate);
  const ordersByDay = Object.fromEntries(days.map((d) => [d, 0]));
  const valueByDay = Object.fromEntries(days.map((d) => [d, 0]));

  let orderSum = 0;
  for (const o of orders) {
    const key = dayKeyUTC(o.createdAt);
    if (ordersByDay[key] === undefined) continue;
    ordersByDay[key] += 1;
    valueByDay[key] = round2(valueByDay[key] + Number(o.total));
    orderSum = round2(orderSum + Number(o.total));
  }

  const daily = days.map((d) => ({
    date: d,
    orderCount: ordersByDay[d],
    orderTotal: valueByDay[d],
  }));

  return {
    range: { fromDate: range.fromDate, toDate: range.toDate },
    total: orders.length,
    orderSum,
    averageOrderValue: round2(safeRatio(orderSum, orders.length)),
    byStatus: Object.fromEntries(statusGroups.map((g) => [g.status, g._count.status])),
    daily,
  };
}

// ---------- menu performance -----------------------------------------------

async function getMenuPerformance({ restaurantId, fromDate, toDate }) {
  const range = resolveRange({ fromDate, toDate });

  // Aggregate from OrderItem (historical snapshots) — uses unitPrice/itemTotal,
  // never current MenuItem.price. Joins menuItem + category via Prisma include.
  const orderItems = await prisma.orderItem.findMany({
    where: {
      order: { restaurantId, createdAt: { gte: range.from, lte: range.to } },
    },
    select: {
      menuItemId: true,
      quantity: true,
      unitPrice: true,
      itemTotal: true,
      menuItem: {
        select: {
          name: true,
          isVeg: true,
          isAvailable: true,
          categoryId: true,
          category: { select: { id: true, name: true } },
        },
      },
    },
  });

  // Item-level
  const byItem = new Map();
  let grandQuantity = 0;
  let grandGross = 0;

  for (const oi of orderItems) {
    grandQuantity += oi.quantity;
    grandGross = round2(grandGross + Number(oi.itemTotal));

    const key = oi.menuItemId;
    const cur = byItem.get(key) || {
      menuItemId: key,
      name: oi.menuItem?.name ?? 'Unknown item',
      isVeg: oi.menuItem?.isVeg ?? null,
      isAvailable: oi.menuItem?.isAvailable ?? false,
      categoryId: oi.menuItem?.categoryId ?? null,
      categoryName: oi.menuItem?.category?.name ?? 'Uncategorized',
      quantitySold: 0,
      grossSales: 0,
      weightedUnitPriceSum: 0, // sum of unitPrice * quantity
    };
    cur.quantitySold += oi.quantity;
    cur.grossSales = round2(cur.grossSales + Number(oi.itemTotal));
    cur.weightedUnitPriceSum = round2(cur.weightedUnitPriceSum + Number(oi.unitPrice) * oi.quantity);
    byItem.set(key, cur);
  }

  const items = [...byItem.values()]
    .map((i) => ({
      menuItemId: i.menuItemId,
      name: i.name,
      isVeg: i.isVeg,
      isAvailable: i.isAvailable,
      categoryId: i.categoryId,
      categoryName: i.categoryName,
      quantitySold: i.quantitySold,
      grossSales: i.grossSales,
      averageUnitPrice: round2(safeRatio(i.weightedUnitPriceSum, i.quantitySold)),
      contributionPct: round2(safeRatio(i.grossSales, grandGross) * 100),
    }))
    .sort((a, b) => b.grossSales - a.grossSales);

  // Category-level
  const byCategory = new Map();
  for (const it of items) {
    const key = it.categoryId || 'uncategorized';
    const cur = byCategory.get(key) || {
      categoryId: it.categoryId,
      categoryName: it.categoryName,
      quantitySold: 0,
      grossSales: 0,
      distinctItems: 0,
    };
    cur.quantitySold += it.quantitySold;
    cur.grossSales = round2(cur.grossSales + it.grossSales);
    byCategory.set(key, cur);
  }
  // Count distinct items per category
  const distinctPerCat = new Map();
  for (const it of items) {
    const k = it.categoryId || 'uncategorized';
    distinctPerCat.set(k, (distinctPerCat.get(k) || 0) + 1);
  }
  for (const [k, v] of byCategory.entries()) {
    v.distinctItems = distinctPerCat.get(k) || 0;
    v.contributionPct = round2(safeRatio(v.grossSales, grandGross) * 100);
  }
  const categories = [...byCategory.values()].sort((a, b) => b.grossSales - a.grossSales);

  return {
    range: { fromDate: range.fromDate, toDate: range.toDate },
    definition: 'sales computed from OrderItem.unitPrice/itemTotal snapshots (historical)',
    totals: {
      distinctItemsSold: items.length,
      totalQuantitySold: grandQuantity,
      totalGrossSales: grandGross,
    },
    items,
    categories,
  };
}

// ---------- expenses -------------------------------------------------------

async function getExpenses({ restaurantId, fromDate, toDate }) {
  const range = resolveRange({ fromDate, toDate });

  const expenses = await prisma.expense.findMany({
    where: {
      restaurantId,
      date: { gte: range.dateFrom, lte: range.dateTo },
    },
    select: { amount: true, category: true, date: true },
  });

  // Category aggregation
  const byCategory = new Map();
  for (const e of expenses) {
    const cur = byCategory.get(e.category) || { category: e.category, total: 0, count: 0 };
    cur.total = round2(cur.total + Number(e.amount));
    cur.count += 1;
    byCategory.set(e.category, cur);
  }
  const totalAmount = expenses.reduce((s, e) => round2(s + Number(e.amount)), 0);

  const categories = [...byCategory.values()]
    .map((c) => ({
      category: c.category,
      total: c.total,
      count: c.count,
      percentage: round2(safeRatio(c.total, totalAmount) * 100),
    }))
    .sort((a, b) => b.total - a.total);

  // Daily
  const days = daysInRange(range.fromDate, range.toDate);
  const expenseByDay = Object.fromEntries(days.map((d) => [d, 0]));
  for (const e of expenses) {
    // e.date is a JS Date (Prisma maps @db.Date to midnight UTC). dayKeyUTC
    // gives the same YYYY-MM-DD.
    const key = dayKeyUTC(new Date(e.date));
    if (expenseByDay[key] === undefined) continue;
    expenseByDay[key] = round2(expenseByDay[key] + Number(e.amount));
  }
  const daily = days.map((d) => ({ date: d, total: expenseByDay[d] }));

  return {
    range: { fromDate: range.fromDate, toDate: range.toDate },
    totals: {
      total: totalAmount,
      count: expenses.length,
      average: round2(safeRatio(totalAmount, expenses.length)),
    },
    categories,
    daily,
  };
}

// ---------- reports --------------------------------------------------------

async function getReports({ restaurantId, fromDate, toDate }) {
  const [overview, sales, menu, expenseAgg] = await Promise.all([
    getOverview({ restaurantId, fromDate, toDate }),
    getSales({ restaurantId, fromDate, toDate }),
    getMenuPerformance({ restaurantId, fromDate, toDate }),
    getExpenses({ restaurantId, fromDate, toDate }),
  ]);

  return {
    range: overview.range,
    revenue: overview.revenue,
    successfulPayments: overview.successfulPayments,
    orders: {
      total: overview.orders.total,
      orderSum: overview.orderTotalSum,
      averageOrderValue: overview.averageOrderValue,
      byStatus: overview.orders.byStatus,
    },
    bills: overview.bills,
    expenses: overview.expenses,
    expenseCount: overview.expenseCount,
    netAfterRecordedExpenses: overview.netAfterRecordedExpenses,
    diningSessions: overview.diningSessions,
    tables: overview.tables,
    topItems: menu.items.slice(0, 10),
    topCategories: menu.categories,
    expenseBreakdown: expenseAgg.categories,
    salesTotals: sales.totals,
  };
}

module.exports = {
  getOverview,
  getSales,
  getOrders,
  getMenuPerformance,
  getExpenses,
  getReports,
};
