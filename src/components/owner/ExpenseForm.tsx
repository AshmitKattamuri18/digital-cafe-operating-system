import { useEffect, useState } from "react";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Input } from "../ui/Input";
import { Select } from "../ui/Select";
import type { ExpenseDraft } from "../../hooks/useOwnerExpenses";

const CATEGORIES: string[] = [
  "INGREDIENTS",
  "ELECTRICITY",
  "GAS",
  "STAFF_SALARY",
  "RENT",
  "PACKAGING",
  "MAINTENANCE",
  "OTHER",
];

function labelOf(value: string): string {
  return value.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

interface ExpenseFormProps {
  open: boolean;
  initial?: {
    id?: string;
    description?: string;
    category?: string;
    amount?: number;
    date?: string;
  } | null;
  onClose: () => void;
  onSubmit: (draft: ExpenseDraft, id?: string) => void;
}

export function ExpenseForm({ open, initial, onClose, onSubmit }: ExpenseFormProps) {
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("INGREDIENTS");
  const [amount, setAmount] = useState<number>(0);
  const [date, setDate] = useState("");
  const [errors, setErrors] = useState<{ description?: string; amount?: string; date?: string }>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setDescription(initial?.description ?? "");
    setCategory(initial?.category ?? "INGREDIENTS");
    setAmount(initial?.amount ?? 0);
    setDate(initial?.date ?? new Date().toISOString().slice(0, 10));
  }, [open, initial]);

  const submit = () => {
    const next: typeof errors = {};
    if (!description.trim()) next.description = "Description is required.";
    if (!(amount > 0)) next.amount = "Amount must be greater than 0.";
    if (!date) next.date = "Date is required.";
    setErrors(next);
    if (next.description ?? next.amount ?? next.date) return;
    onSubmit({ description: description.trim(), category, amount, date }, initial?.id);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={initial ? "Edit expense" : "Add expense"}
      description="Recorded against the backend expense ledger."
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
          value={description}
          error={errors.description}
          onChange={(e) => {
            setDescription(e.target.value);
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
            value={date}
            error={errors.date}
            onChange={(e) => {
              setDate(e.target.value);
            }}
          />
        </div>
        <Select
          label="Category"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
          }}
          options={CATEGORIES.map((c) => ({ value: c, label: labelOf(c) }))}
        />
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
