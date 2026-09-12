import * as React from "react";
import type { Expense } from "../types";
import { expenses as seedExpenses } from "../data/expenses";
import { useToast } from "../components/ui/Toast";

/* Owner expense ledger. Seeded from static data, then fully local:
   localStorage persistence, add/edit/delete with toasts. */

const KEY = "brewbean:expenses/v1";

export interface ExpenseDraft {
  title: string;
  category: Expense["category"];
  amount: number;
  incurredOn: string;
  paymentMethod: NonNullable<Expense["paymentMethod"]>;
  notes: string;
}

interface ExpenseContextValue {
  expenses: Expense[];
  saveExpense: (draft: ExpenseDraft, id?: string) => void;
  deleteExpense: (id: string) => void;
  resetExpenses: () => void;
}

const ExpenseContext = React.createContext<ExpenseContextValue | null>(null);

export function useExpenses(): ExpenseContextValue {
  const ctx = React.useContext(ExpenseContext);
  if (!ctx) throw new Error("useExpenses must be used inside ExpenseProvider");
  return ctx;
}

function load(): Expense[] {
  try {
    if (typeof window === "undefined") return seedExpenses;
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return seedExpenses.map((e) => ({ ...e }));
    const parsed = JSON.parse(raw) as Expense[];
    return Array.isArray(parsed) ? parsed : seedExpenses.map((e) => ({ ...e }));
  } catch {
    return seedExpenses.map((e) => ({ ...e }));
  }
}

export function ExpenseProvider({ children }: { children: React.ReactNode }) {
  const [expenses, setExpenses] = React.useState<Expense[]>(load);
  const { notify } = useToast();

  React.useEffect(() => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(expenses));
    } catch {
      // ignore — ledger still works in memory
    }
  }, [expenses]);

  const value = React.useMemo<ExpenseContextValue>(
    () => ({
      expenses,
      saveExpense: (draft, id) => {
        if (id) {
          setExpenses((prev) =>
            prev.map((e) =>
              e.id === id
                ? {
                    ...e,
                    title: draft.title,
                    category: draft.category,
                    amount: draft.amount,
                    incurredOn: draft.incurredOn,
                    paymentMethod: draft.paymentMethod,
                    notes: draft.notes || undefined,
                  }
                : e,
            ),
          );
          notify("success", "Expense updated", draft.title);
        } else {
          const created: Expense = {
            id: `e-${Date.now().toString(36)}`,
            title: draft.title,
            category: draft.category,
            amount: draft.amount,
            incurredOn: draft.incurredOn,
            paymentMethod: draft.paymentMethod,
            notes: draft.notes || undefined,
            recordedBy: "Owner",
            createdAt: new Date().toISOString(),
          };
          setExpenses((prev) => [created, ...prev]);
          notify("success", "Expense recorded", draft.title);
        }
      },
      deleteExpense: (id) => {
        const found = expenses.find((e) => e.id === id);
        setExpenses((prev) => prev.filter((e) => e.id !== id));
        notify("info", "Expense deleted", found?.title ?? "");
      },
      resetExpenses: () => {
        setExpenses(seedExpenses.map((e) => ({ ...e })));
        notify("info", "Expenses reset", "Restored the seed ledger.");
      },
    }),
    [expenses, notify],
  );

  return <ExpenseContext.Provider value={value}>{children}</ExpenseContext.Provider>;
}
