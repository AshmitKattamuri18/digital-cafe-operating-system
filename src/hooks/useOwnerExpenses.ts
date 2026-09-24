import * as React from 'react';
import { post, patch, del, get, isApiError } from '../lib/api';
import { useSocket } from '../hooks/useSocket';
import { SOCKET_EVENTS } from '../hooks/socketEvents';

export interface ExpenseDto {
  id: string;
  description: string;
  category: string;
  amount: number;
  date: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseDraft {
  description: string;
  category: string;
  amount: number;
  date: string;
}

export function useOwnerExpenses(): {
  expenses: ExpenseDto[];
  loading: boolean;
  error: string | null;
  createExpense: (draft: ExpenseDraft) => Promise<void>;
  updateExpense: (id: string, draft: ExpenseDraft) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  refetch: () => void;
} {
  const [expenses, setExpenses] = React.useState<ExpenseDto[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [cycle, setCycle] = React.useState(0);

  const fetchExpenses = React.useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      // Daily 30-day range by default
      const now = new Date();
      const end = now.toISOString().slice(0, 10);
      const start = new Date(now.getTime() - 29 * 86400000).toISOString().slice(0, 10);
      const res = await get<{ expenses: ExpenseDto[] }>('/api/expense', {
        fromDate: start,
        toDate: end,
      });
      setExpenses(res.expenses ?? []);
    } catch (e) {
      setError(isApiError(e) ? e.message : 'Failed to load expenses.');
    } finally {
      setLoading(false);
    }
  }, [cycle]);

  React.useEffect(() => {
    fetchExpenses();
  }, [fetchExpenses]);

  const refetch = React.useCallback(() => {
    setCycle((c) => c + 1);
  }, []);

  const createExpense = React.useCallback(
    async (draft: ExpenseDraft) => {
      try {
        const res = await post<{ expense: ExpenseDto }>('/api/expense', {
          description: draft.description,
          category: draft.category,
          amount: draft.amount,
          date: draft.date,
        });
        setExpenses((prev) => [res.expense, ...prev]);
      } catch (e) {
        setError(isApiError(e) ? e.message : 'Failed to create expense.');
        throw e;
      }
    },
    [],
  );

  const updateExpense = React.useCallback(
    async (id: string, draft: ExpenseDraft) => {
      try {
        const res = await patch<{ expense: ExpenseDto }>(`/api/expense/${id}`, {
          description: draft.description,
          category: draft.category,
          amount: draft.amount,
          date: draft.date,
        });
        setExpenses((prev) =>
          prev.map((e) => (e.id === id ? res.expense : e)),
        );
      } catch (e) {
        setError(isApiError(e) ? e.message : 'Failed to update expense.');
        throw e;
      }
    },
    [],
  );

  const deleteExpense = React.useCallback(
    async (id: string) => {
      try {
        await del(`/api/expense/${id}`);
        setExpenses((prev) => prev.filter((e) => e.id !== id));
      } catch (e) {
        setError(isApiError(e) ? e.message : 'Failed to delete expense.');
        throw e;
      }
    },
    [],
  );

  // Realtime: refresh expenses when backend emits CRUD events
  const { socket, on, off } = useSocket();
  React.useEffect(() => {
    if (!socket) return;
    const handleCreated = () => setCycle((c) => c + 1);
    const handleUpdated = () => setCycle((c) => c + 1);
    const handleDeleted = () => setCycle((c) => c + 1);
    on(SOCKET_EVENTS.EXPENSE_CREATED, handleCreated);
    on(SOCKET_EVENTS.EXPENSE_UPDATED, handleUpdated);
    on(SOCKET_EVENTS.EXPENSE_DELETED, handleDeleted);
    return () => {
      off(SOCKET_EVENTS.EXPENSE_CREATED, handleCreated);
      off(SOCKET_EVENTS.EXPENSE_UPDATED, handleUpdated);
      off(SOCKET_EVENTS.EXPENSE_DELETED, handleDeleted);
    };
  }, [socket, on, off]);

  return { expenses, loading, error, createExpense, updateExpense, deleteExpense, refetch };
}
