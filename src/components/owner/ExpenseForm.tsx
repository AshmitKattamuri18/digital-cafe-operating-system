import { useEffect, useState } from "react";
import type { Expense, ExpenseCategory, ExpensePaymentMethod } from "../../types";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Input } from "../ui/Input";
import { Select } from "../ui/Select";
import type { ExpenseDraft } from "../../store/expenses";

const CATEGORIES: ExpenseCategory[] = [
  "ingredients",
  "dairy",
  "beverages",
  "staff",
  "salaries",
  "utilities",
  "rent",
  "maintenance",
  "marketing",
  "supplies",
  "equipment",
  "other",
];

const METHODS: ExpensePaymentMethod[] = ["cash", "upi", "card", "bank_transfer"];

function labelOf(value: string): string {
  return value.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

interface ExpenseFormProps {
  open: boolean;
  initial?: Expense | null;
  onClose: () => void;
  onSubmit: (draft: ExpenseDraft, id?: string) => void;
}

export function ExpenseForm({ open, initial, onClose, onSubmit }: ExpenseFormProps) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>("ingredients");
  const [amount, setAmount] = useState<number>(0);
  const [incurredOn, setIncurredOn] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<ExpensePaymentMethod>("upi");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<{ title?: string; amount?: string; incurredOn?: string }>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setTitle(initial?.title ?? "");
    setCategory(initial?.category ?? "ingredients");
    setAmount(initial?.amount ?? 0);
    setIncurredOn(initial?.incurredOn ?? new Date().toISOString().slice(0, 10));
    setPaymentMethod(initial?.paymentMethod ?? "upi");
    setNotes(initial?.notes ?? "");
  }, [open, initial]);

  const submit = () => {
    const next: typeof errors = {};
    if (!title.trim()) next.title = "Description is required.";
    if (!(amount > 0)) next.amount = "Amount must be greater than 0.";
    if (!incurredOn) next.incurredOn = "Date is required.";
    setErrors(next);
    if (next.title ?? next.amount ?? next.incurredOn) return;
    onSubmit({ title: title.trim(), category, amount, incurredOn, paymentMethod, notes: notes.trim() }, initial?.id);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={initial ? "Edit expense" : "Add expense"}
      description="Recorded locally — accounting sync arrives with the backend."
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex flex-col gap-3"
        noValidate
      >
        <Input
          label="Description"
          value={title}
          error={errors.title}
          onChange={(e) => {
            setTitle(e.target.value);
          }}
          placeholder="Fresh vegetables"
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Amount (₹)"
            type="number"
            min={0}
            value={Number.isNaN(amount) ? "" : amount}
            error={errors.amount}
            onChange={(e) => {
              setAmount(Number(e.target.value));
            }}
          />
          <Input
            label="Date"
            type="date"
            value={incurredOn}
            error={errors.incurredOn}
            onChange={(e) => {
              setIncurredOn(e.target.value);
            }}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value as ExpenseCategory);
            }}
            options={CATEGORIES.map((c) => ({ value: c, label: labelOf(c) }))}
          />
          <Select
            label="Payment method"
            value={paymentMethod}
            onChange={(e) => {
              setPaymentMethod(e.target.value as ExpensePaymentMethod);
            }}
            options={METHODS.map((m) => ({ value: m, label: labelOf(m) }))}
          />
        </div>
        <label className="type-label flex flex-col gap-1.5" htmlFor="exp-notes">
          Notes <span className="font-normal text-muted">(optional)</span>
          <textarea
            id="exp-notes"
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
            }}
            rows={2}
            placeholder="Supplier, invoice ref…"
            className="w-full rounded-xl border border-border bg-card px-3 py-2 text-[0.9375rem] font-normal"
          />
        </label>
        <div className="flex gap-2">
          <Button variant="outline" size="md" type="button" onClick={onClose} className="flex-1">
            Cancel
          </Button>
          <Button variant="primary" size="md" type="submit" className="flex-1">
            {initial ? "Save changes" : "Add expense"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
