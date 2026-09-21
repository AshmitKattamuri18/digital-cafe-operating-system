import { useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import type { MenuCategory } from "../../types";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Input } from "../ui/Input";
import { Badge } from "../ui/Badge";

interface MenuCategoryManagerProps {
  open: boolean;
  categories: MenuCategory[];
  countFor: (categoryId: string) => number;
  onClose: () => void;
  onSave: (input: { id?: string; name: string; description?: string }) => void;
  onToggle: (id: string, active: boolean) => void;
  onDelete: (id: string) => void;
}

/* Category add/rename/activate/deactivate. Delete delegates to backend — if the
   category still has items the backend may reject the removal. */
export function MenuCategoryManager({
  open,
  categories,
  countFor,
  onClose,
  onSave,
  onToggle,
  onDelete,
}: MenuCategoryManagerProps) {
  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName("");
      setEditingId(null);
      setError(null);
    }
  }, [open]);

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Category name is required.");
      return;
    }
    if (categories.some((c) => c.id !== editingId && c.name.toLowerCase() === trimmed.toLowerCase())) {
      setError("A category with this name already exists.");
      return;
    }
    onSave(editingId ? { id: editingId, name: trimmed } : { name: trimmed });
    setName("");
    setEditingId(null);
    setError(null);
  };

  return (
    <Dialog open={open} onClose={onClose} title="Manage categories" description="Add, rename or deactivate categories.">
      <div className="flex flex-col gap-3">
        <ul className="flex max-h-64 flex-col gap-2 overflow-y-auto">
          {categories.map((c) => {
            const count = countFor(c.id);
            const inactive = c.isActive === false;
            return (
              <li
                key={c.id}
                className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="type-card-title truncate">
                    {c.name} {inactive && <Badge variant="outline">Inactive</Badge>}
                  </p>
                  <p className="type-caption">
                    {count} item{count === 1 ? "" : "s"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(c.id);
                    setName(c.name);
                    setError(null);
                  }}
                  aria-label={`Rename ${c.name}`}
                  className="flex size-8 items-center justify-center rounded-lg text-muted hover:bg-cream-100 hover:text-foreground"
                >
                  <Pencil className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onToggle(c.id, false);
                  }}
                  aria-label={`${inactive ? "Activate" : "Deactivate"} ${c.name}`}
                  aria-pressed={!inactive}
                  className="h-8 rounded-lg bg-cream-100 px-3 text-[0.8125rem] font-semibold text-espresso-700 hover:bg-cream-200"
                >
                  {inactive ? "Activate" : "Deactivate"}
                </button>
                {!inactive && (
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(c.id);
                    }}
                    aria-label={`Delete ${c.name}`}
                    title="Delete category"
                    className="h-8 rounded-lg bg-error-bg px-2 text-[0.8125rem] font-semibold text-error hover:brightness-95"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <div className="flex gap-2">
          <div className="flex-1">
            <Input
              label={editingId ? "Rename category" : "New category"}
              value={name}
              error={error ?? undefined}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              placeholder="e.g. Combos"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  submit();
                }
              }}
            />
          </div>
          <Button variant="primary" size="md" type="button" onClick={submit} className="mt-6 shrink-0">
            <Plus className="size-4" aria-hidden />
            {editingId ? "Rename" : "Add"}
          </Button>
        </div>
        {editingId && (
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setName("");
              setError(null);
            }}
            className="type-body self-start font-semibold text-muted hover:text-foreground"
          >
            Cancel rename
          </button>
        )}
      </div>
    </Dialog>
  );
}
