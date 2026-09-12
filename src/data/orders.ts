import type { Order, WaiterRequest } from "../types";

export const orders: Order[] = [
  {
    id: "ord-1042",
    sessionId: "s-101",
    tableId: "t-01",
    items: [
      { id: "oi-1", menuItemId: "m-01", name: "Cappuccino", unitPrice: 180, quantity: 2, status: "served" },
      { id: "oi-2", menuItemId: "m-09", name: "Butter Croissant", unitPrice: 140, quantity: 2, status: "served" },
    ],
    status: "served",
    placedAt: "2026-09-11T09:12:00+05:30",
    updatedAt: "2026-09-11T09:28:00+05:30",
    subtotal: 640,
    tax: 32,
    total: 672,
  },
  {
    id: "ord-1043",
    sessionId: "s-102",
    tableId: "t-03",
    items: [
      {
        id: "oi-3",
        menuItemId: "m-03",
        name: "Vietnamese Iced Coffee",
        unitPrice: 220,
        quantity: 1,
        status: "preparing",
      },
      {
        id: "oi-4",
        menuItemId: "m-08",
        name: "Pesto Paneer Sandwich",
        unitPrice: 230,
        quantity: 1,
        notes: "Extra pesto",
        status: "preparing",
      },
    ],
    status: "preparing",
    placedAt: "2026-09-11T09:41:00+05:30",
    updatedAt: "2026-09-11T09:44:00+05:30",
    subtotal: 450,
    tax: 23,
    total: 473,
  },
  {
    id: "ord-1044",
    sessionId: "s-103",
    tableId: "t-06",
    items: [
      { id: "oi-5", menuItemId: "m-05", name: "Masala Chai", unitPrice: 120, quantity: 3, status: "placed" },
      { id: "oi-6", menuItemId: "m-11", name: "Alfredo Pasta", unitPrice: 290, quantity: 2, status: "placed" },
    ],
    status: "placed",
    placedAt: "2026-09-11T09:52:00+05:30",
    updatedAt: "2026-09-11T09:52:00+05:30",
    subtotal: 940,
    tax: 47,
    total: 987,
  },
];

export const waiterRequests: WaiterRequest[] = [
  {
    id: "wr-11",
    tableId: "t-01",
    sessionId: "s-101",
    type: "bill",
    status: "open",
    createdAt: "2026-09-11T09:50:00+05:30",
  },
  {
    id: "wr-12",
    tableId: "t-06",
    sessionId: "s-103",
    type: "water",
    status: "acknowledged",
    createdAt: "2026-09-11T09:47:00+05:30",
  },
];
