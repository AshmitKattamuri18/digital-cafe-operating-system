import type { Expense } from "../types";

export const expenses: Expense[] = [
  {
    id: "e-01",
    title: "Milk — daily dairy",
    category: "dairy",
    amount: 2400,
    incurredOn: "2026-09-11",
    recordedBy: "Asha (manager)",
  },
  {
    id: "e-02",
    title: "Arabica beans — 5 kg",
    category: "beverages",
    amount: 6800,
    incurredOn: "2026-09-10",
    notes: "Single-origin Chikmagalur lot",
    recordedBy: "Asha (manager)",
  },
  {
    id: "e-03",
    title: "Sourdough flour & butter",
    category: "ingredients",
    amount: 3150,
    incurredOn: "2026-09-09",
    recordedBy: "Chef Rao",
  },
  {
    id: "e-04",
    title: "Electricity — August",
    category: "utilities",
    amount: 9400,
    incurredOn: "2026-09-05",
    recordedBy: "Asha (manager)",
  },
  {
    id: "e-05",
    title: "Espresso machine service",
    category: "maintenance",
    amount: 4500,
    incurredOn: "2026-09-03",
    recordedBy: "Owner",
  },
];
