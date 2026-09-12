import { getLiveCategories, getLiveItems } from "./menuRegistry";
import { orders, waiterRequests } from "../data/orders";
import { tables } from "../data/tables";
import { expenses } from "../data/expenses";

/* Read-only mock data access for Phase 1 placeholders.
   Phase 2+ will replace these with real service calls — the import
   surface (function names) is kept stable on purpose. */
export const mockStore = {
  getMenuCategories: () => getLiveCategories(),
  getMenuItems: () => getLiveItems(),
  getTables: () => tables,
  getOrders: () => orders,
  getWaiterRequests: () => waiterRequests,
  getExpenses: () => expenses,
};
