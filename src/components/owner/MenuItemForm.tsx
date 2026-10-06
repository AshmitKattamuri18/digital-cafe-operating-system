import { useEffect, useState } from "react";
import type { DietaryTag, MenuCategory, MenuItem } from "../../types";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Input } from "../ui/Input";
import { Select } from "../ui/Select";

export interface MenuItemDraft {
  name: string;
  description: string;
  categoryId: string;
  price: number;
  foodCost: number | undefined;
  prepTimeMins: number;
  dietary: DietaryTag;
  badge: MenuItem["badge"];
  isAvailable: boolean;
  /** Passed as backend `image` field */
  image?: string;
}

interface MenuItemFormProps {
  open: boolean;
  mode: "add" | "edit";
  initial?: MenuItem | null;
  categories: MenuCategory[];
  onClose: () => void;
  onSubmit: (draft: MenuItemDraft, id?: string) => void;
}

const empty: MenuItemDraft = {
  name: "",
  description: "",
  categoryId: "",
  price: 0,
  foodCost: undefined,
  prepTimeMins: 10,
  dietary: "veg",
  badge: undefined,
  isAvailable: true,
  image: "",
};

/* Shared add/edit form. Validation is inline per field; margin stays derived
   and is never editable. */
export function MenuItemForm({ open, mode, initial, categories, onClose, onSubmit }: MenuItemFormProps) {
  const [draft, setDraft] = useState<MenuItemDraft>(empty);
  const [errors, setErrors] = useState<Partial<Record<keyof MenuItemDraft, string>>>({});
  const [image, setImage] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setImage('');
    setDraft(
      initial
        ? {
            name: initial.name,
            description: initial.description,
            categoryId: initial.categoryId,
            price: initial.price,
            foodCost: initial.foodCost,
            prepTimeMins: initial.prepTimeMins,
            dietary: initial.dietary,
            badge: initial.badge,
            isAvailable: initial.isAvailable,
          }
        : { ...empty, categoryId: categories[0]?.id ?? '' },
    );
  }, [open, initial, categories]);

  const set = <K extends keyof MenuItemDraft>(key: K, value: MenuItemDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const validate = (): boolean => {
    const next: typeof errors = {};
    if (!draft.name.trim()) next.name = "Item name is required.";
    if (!draft.categoryId) next.categoryId = "Choose a category.";
    if (!(draft.price > 0)) next.price = "Price must be greater than 0.";
    if (draft.foodCost !== undefined && !(draft.foodCost >= 0)) next.foodCost = "Food cost cannot be negative.";
    if (!(draft.prepTimeMins > 0)) next.prepTimeMins = "Preparation time must be greater than 0.";
    if (draft.foodCost !== undefined && draft.price > 0 && draft.foodCost > draft.price) {
      next.foodCost = "Food cost exceeds the selling price.";
    }
    setErrors(next);
    return (
      next.name === undefined &&
      next.categoryId === undefined &&
      next.price === undefined &&
      next.foodCost === undefined &&
      next.prepTimeMins === undefined
    );
  };

  const margin =
    draft.price > 0 && draft.foodCost !== undefined
      ? (((draft.price - draft.foodCost) / draft.price) * 100).toFixed(1)
      : null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={mode === "add" ? "Add menu item" : `Edit ${initial?.name ?? "item"}`}
      description="Prices and details are validated by the backend on save."
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (validate())
            onSubmit(
              {
                ...draft,
                name: draft.name.trim(),
                image: image || undefined,
              },
              initial?.id,
            );
        }}
        className="flex flex-col gap-3"
        noValidate
      >
        <Input
          label="Item name"
          value={draft.name}
          error={errors.name}
          onChange={(e) => {
            set("name", e.target.value);
          }}
          placeholder="Margherita Pizza"
        />
        <label className="type-label flex flex-col gap-1.5" htmlFor="mi-desc">
          Description
          <textarea
            id="mi-desc"
            value={draft.description}
            onChange={(e) => {
              set("description", e.target.value);
            }}
            placeholder="Classic tomato, mozzarella and basil."
            rows={2}
            className="w-full rounded-xl border border-border bg-card px-3 py-2 text-[0.9375rem] font-normal"
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Category"
            value={draft.categoryId}
            error={errors.categoryId}
            onChange={(e) => {
              set("categoryId", e.target.value);
            }}
            options={categories.filter((c) => c.isActive !== false).map((c) => ({ value: c.id, label: c.name }))}
            placeholder="Choose…"
          />
          <Select
            label="Type"
            value={draft.dietary}
            onChange={(e) => {
              set("dietary", e.target.value as DietaryTag);
            }}
            options={[
              { value: "veg", label: "Veg" },
              { value: "vegan", label: "Vegan" },
              { value: "egg", label: "Egg" },
              { value: "non_veg", label: "Non-veg" },
            ]}
          />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Input
            label="Price (₹)"
            type="number"
            min={0}
            value={Number.isNaN(draft.price) ? "" : draft.price}
            error={errors.price}
            onChange={(e) => {
              set("price", Number(e.target.value));
            }}
          />
          <Input
            label="Food cost (₹)"
            type="number"
            min={0}
            value={draft.foodCost ?? ""}
            error={errors.foodCost}
            placeholder="Optional"
            onChange={(e) => {
              set("foodCost", e.target.value === "" ? undefined : Number(e.target.value));
            }}
          />
          <Input
            label="Prep (min)"
            type="number"
            min={1}
            value={draft.prepTimeMins}
            error={errors.prepTimeMins}
            onChange={(e) => {
              set("prepTimeMins", Number(e.target.value));
            }}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Badge"
            value={draft.badge ?? ""}
            onChange={(e) => {
              set("badge", (e.target.value || undefined) as MenuItem["badge"]);
            }}
            options={[
              { value: "Bestseller", label: "Bestseller" },
              { value: "Popular", label: "Popular" },
              { value: "Chef's Pick", label: "Chef's Pick" },
              { value: "Signature", label: "Signature" },
              { value: "Fan Favourite", label: "Fan Favourite" },
            ]}
            placeholder="None"
          />
          <Select
            label="Availability"
            value={draft.isAvailable ? "yes" : "no"}
            onChange={(e) => {
              set("isAvailable", e.target.value === "yes");
            }}
            options={[
              { value: "yes", label: "Available" },
              { value: "no", label: "Sold out" },
            ]}
          />
        </div>
        <Input
          label="Image URL (optional)"
          value={image}
          onChange={(e) => {
            setImage(e.target.value);
          }}
          placeholder="https://…"
        />
        <p className="type-caption" aria-live="polite">
          {margin === null
            ? 'Margin appears once price and food cost are set.'
            : `Gross margin: ${margin}% (derived, not editable).`}
        </p>
        <div className="flex gap-2">
          <Button variant="outline" size="md" type="button" onClick={onClose} className="flex-1">
            Cancel
          </Button>
          <Button variant="primary" size="md" type="submit" className="flex-1">
            {mode === 'add' ? 'Add item' : 'Save changes'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
