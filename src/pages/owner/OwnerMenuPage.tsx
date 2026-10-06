import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Pencil,
  Plus,
  Power,
  Search,
  Shapes,
  Trash2,
} from 'lucide-react';
import type { MenuItem } from '../../types';
import { useOwnerMenu, type MenuItemDraft } from '../../hooks/useOwnerMenu';
import { formatINR } from '../../lib/utils';
import { marginPct } from '../../lib/pricing';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';
import { Dialog } from '../../components/ui/Dialog';
import { EmptyState } from '../../components/ui/States';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Select } from '../../components/ui/Select';
import { MenuCategoryManager } from '../../components/owner/MenuCategoryManager';
import { MenuItemForm } from '../../components/owner/MenuItemForm';
import { VegMark } from '../../components/customer/FoodCard';

type DietFilter = 'all' | 'veg' | 'non_veg';
type AvailFilter = 'all' | 'available' | 'unavailable';
type SortKey = 'name' | 'price' | 'foodCost' | 'margin';

function marginText(item: MenuItem): string {
  const m = marginPct(item.price, item.foodCost);
  return m === null ? 'N/A' : `${m.toFixed(1)}%`;
}

/* Full menu operations: KPIs, search/filter/sort, responsive table→cards,
   shared add/edit form, availability toggle, delete.
   Backed by backend menu APIs — no local registry dependency. */
export function OwnerMenuPage() {
  const hook = useOwnerMenu();
  const {
    categories,
    items,
    loading,
    error,
    refetch,
    createCategory,
    updateCategory,
    deleteCategory,
    createItem,
    updateItem,
    toggleItemAvailability,
    deleteItem,
  } = hook;

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [diet, setDiet] = useState<DietFilter>('all');
  const [avail, setAvail] = useState<AvailFilter>('all');
  const [sort, setSort] = useState<SortKey>('name');
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'add' | 'edit'>('add');
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const [catOpen, setCatOpen] = useState(false);
  const [deleting, setDeleting] = useState<MenuItem | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Error toast
  useEffect(() => {
    if (error) {
      setToastMsg(error);
      const t = window.setTimeout(() => setToastMsg(null), 4000);
      return () => window.clearTimeout(t);
    }
  }, [error]);

  const catName = (id: string) => categories.find((c) => c.id === id)?.name ?? 'Unknown';

  // Build visible filtered/sorted list
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    let rows = items.filter((m) => {
      if (avail === 'available' && !m.isAvailable) return false;
      if (avail === 'unavailable' && m.isAvailable) return false;
      if (category !== 'all' && m.categoryId !== category) return false;
      if (diet === 'veg' && m.dietary === 'non_veg') return false;
      if (diet === 'non_veg' && m.dietary !== 'non_veg') return false;
      if (!q) return true;
      return [m.name, m.description, catName(m.categoryId)].some((f) => f.toLowerCase().includes(q));
    });
    const marginOf = (m: MenuItem) => marginPct(m.price, m.foodCost) ?? Number.NEGATIVE_INFINITY;
    return [...rows].sort((a, b) => {
      switch (sort) {
        case 'price':
          return b.price - a.price;
        case 'foodCost':
          return (b.foodCost ?? -1) - (a.foodCost ?? -1);
        case 'margin':
          return marginOf(b) - marginOf(a);
        default:
          return a.name.localeCompare(b.name);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, query, category, diet, avail, sort]);

  const total = items.length;
  const available = items.filter((m) => m.isAvailable).length;
  const unavailable = total - available;
  const margins = items
    .map((m) => marginPct(m.price, m.foodCost))
    .filter((m): m is number => m !== null);
  const avgMargin = margins.length > 0 ? margins.reduce((n, m) => n + m, 0) / margins.length : null;

  const kpis = [
    { label: 'Menu items', value: String(total) },
    { label: 'Available', value: String(available) },
    { label: 'Unavailable', value: String(unavailable) },
    { label: 'Categories', value: String(categories.length) },
    { label: 'Avg margin', value: avgMargin === null ? 'N/A' : `${avgMargin.toFixed(1)}%` },
  ];

  const categoryItemCount = (categoryId: string) =>
    items.filter((m) => m.categoryId === categoryId && m.isAvailable).length;

  // Submit add/edit form
  const submitForm = async (draft: MenuItemDraft, id?: string) => {
    try {
      if (id && editing) {
        await updateItem(id, draft);
      } else {
        await createItem(draft);
      }
      setFormOpen(false);
      setEditing(null);
    } catch {
      // Error already set in hook state; toast will show
    }
  };

  // Edit item — pre-populate form with backend DTO
  const openEditItem = (item: MenuItem) => {
    setEditing(item);
    setFormMode('edit');
    setFormOpen(true);
  };

  // Toggle availability = PATCH { isAvailable: !current }
  const toggleAvailability = async (item: MenuItem) => {
    try {
      await toggleItemAvailability(item.id, !item.isAvailable);
    } catch {
      // Error handled by hook
    }
  };

  // Archive = PATCH { isAvailable: false } (makes item unavailable)
  const archiveItem = async (item: MenuItem) => {
    try {
      if (item.isAvailable) {
        await toggleItemAvailability(item.id, false);
      }
    } catch {
      // Error handled by hook
    }
  };

  // Delete = backend DELETE (may be blocked with 409)
  const confirmDelete = (item: MenuItem) => {
    setDeleting(item);
  };

  const executeDelete = async () => {
    if (!deleting) return;
    try {
      await deleteItem(deleting.id);
      setDeleting(null);
    } catch {
      // Error handled by hook — 409 will show in error state
    }
  };

  // ── Category manager callbacks ───────────────────────────────

  const handleCatSave = async (input: { id?: string; name: string; description?: string; displayOrder?: number; isActive?: boolean }) => {
    try {
      if (input.id) {
        await updateCategory(input.id, input.name, input.description, input.isActive);
      } else {
        await createCategory(input.name, input.description);
      }
    } catch {
      // Error handled by hook
    }
  };

  const handleCatToggle = async (id: string, active: boolean) => {
    try {
      await updateCategory(id, undefined, undefined, active);
    } catch {
      // Error handled by hook
    }
  };

  const handleCatDelete = async (id: string) => {
    try {
      await deleteCategory(id);
    } catch {
      // Error handled by hook
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {toastMsg && (
        <div className="rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-error">
          {toastMsg}
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="ml-3 underline hover:no-underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <PageHeader
        title="Menu management"
        subtitle="Items, categories, pricing and availability — edits reflect on the customer menu."
        actions={
          <>
            <Button
              variant="outline"
              size="md"
              onClick={() => { setCatOpen(true); }}
            >
              <Shapes className="size-4" aria-hidden />
              Categories
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                setFormMode('add');
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <Plus className="size-4" aria-hidden />
              Add item
            </Button>
          </>
        }
      />

      {loading ? (
        <LoadingState message="Loading menu…" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5" aria-label="Menu summary">
            {kpis.map((k) => (
              <Card key={k.label}>
                <CardContent className="pt-3 pb-3">
                  <p className="type-price text-xl tabular-nums">{k.value}</p>
                  <p className="type-status text-muted">{k.label}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="flex flex-col gap-2">
            <div role="search" className="relative">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted"
              />
              <label htmlFor="owner-menu-search" className="sr-only">
                Search menu items
              </label>
              <input
                id="owner-menu-search"
                type="search"
                value={query}
                onChange={(e) => { setQuery(e.target.value); }}
                placeholder="Search name, description or category…"
                autoComplete="off"
                className="h-11 w-full rounded-2xl border border-border bg-card pr-4 pl-10 text-[0.9375rem] placeholder:text-muted/70 [&::-webkit-search-cancel-button]:hidden"
              />
            </div>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              <Select
                label="Category"
                value={category}
                onChange={(e) => { setCategory(e.target.value); }}
                options={[
                  { value: 'all', label: 'All categories' },
                  ...categories.map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
              <Select
                label="Diet"
                value={diet}
                onChange={(e) => { setDiet(e.target.value as DietFilter); }}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'veg', label: 'Veg' },
                  { value: 'non_veg', label: 'Non-veg' },
                ]}
              />
              <Select
                label="Availability"
                value={avail}
                onChange={(e) => { setAvail(e.target.value as AvailFilter); }}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'available', label: 'Available' },
                  { value: 'unavailable', label: 'Unavailable' },
                ]}
              />
              <Select
                label="Sort by"
                value={sort}
                onChange={(e) => { setSort(e.target.value as SortKey); }}
                options={[
                  { value: 'name', label: 'Name' },
                  { value: 'price', label: 'Price' },
                  { value: 'foodCost', label: 'Food cost' },
                  { value: 'margin', label: 'Margin' },
                ]}
              />
            </div>
          </div>

          {visible.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No menu items found"
              message="Try a different search or filter — or add a new item."
              actionLabel="Add item"
              onAction={() => {
                setFormMode('add');
                setEditing(null);
                setFormOpen(true);
              }}
            />
          ) : (
            <>
              <div
                className="hidden overflow-x-auto rounded-2xl border border-border lg:block"
                role="region"
                aria-label="Menu items table"
                tabIndex={0}
              >
                <table className="w-full min-w-[880px] border-collapse bg-card text-left">
                  <thead>
                    <tr className="type-status text-muted">
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Item
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Category
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Diet
                      </th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">
                        Price
                      </th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">
                        Food cost
                      </th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">
                        Margin
                      </th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">
                        Prep
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Status
                      </th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((m) => (
                      <tr key={m.id} className="type-body border-t border-border">
                        <td className="px-4 py-2.5">
                          <p className="font-semibold">{m.name}</p>
                          {m.badge && <Badge variant="secondary">{m.badge}</Badge>}
                        </td>
                        <td className="px-4 py-2.5 text-muted">{catName(m.categoryId)}</td>
                        <td className="px-4 py-2.5">
                          <VegMark dietary={m.dietary} />
                        </td>
                        <td className="type-price px-4 py-2.5 text-right tabular-nums">{formatINR(m.price)}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {m.foodCost === undefined ? 'N/A' : formatINR(m.foodCost)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{marginText(m)}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{m.prepTimeMins} min</td>
                        <td className="px-4 py-2.5">
                          <Badge variant={m.isAvailable ? 'success' : 'error'}>
                            {m.isAvailable ? 'Available' : 'Sold out'}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5">
                          <RowActions
                            item={m}
                            onEdit={() => openEditItem(m)}
                            onToggle={() => toggleAvailability(m)}
                            onArchive={() => archiveItem(m)}
                            onDelete={() => confirmDelete(m)}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-2 lg:hidden" aria-label="Menu items">
                {visible.map((m) => (
                  <Card key={m.id}>
                    <CardContent className="flex flex-col gap-2 pt-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-start gap-2">
                          <VegMark dietary={m.dietary} className="mt-1" />
                          <div className="min-w-0">
                            <p className="type-card-title">{m.name}</p>
                            <p className="type-caption">
                              {catName(m.categoryId)} · {m.prepTimeMins} min
                            </p>
                          </div>
                        </div>
                        <Badge variant={m.isAvailable ? 'success' : 'error'}>
                          {m.isAvailable ? 'Available' : 'Sold out'}
                        </Badge>
                      </div>
                      <dl className="type-body grid grid-cols-3 gap-2 rounded-xl bg-background p-2.5 text-center">
                        <div>
                          <dt className="type-caption">Price</dt>
                          <dd className="type-price">{formatINR(m.price)}</dd>
                        </div>
                        <div>
                          <dt className="type-caption">Food cost</dt>
                          <dd className="type-price">{m.foodCost === undefined ? 'N/A' : formatINR(m.foodCost)}</dd>
                        </div>
                        <div>
                          <dt className="type-caption">Margin</dt>
                          <dd className="type-price">{marginText(m)}</dd>
                        </div>
                      </dl>
                      <RowActions
                        item={m}
                        onEdit={() => openEditItem(m)}
                        onToggle={() => toggleAvailability(m)}
                        onArchive={() => archiveItem(m)}
                        onDelete={() => confirmDelete(m)}
                      />
                    </CardContent>
                  </Card>
                ))}
              </div>
            </>
          )}

          <button
            type="button"
            onClick={refetch}
            className="type-caption self-start text-muted hover:text-foreground hover:underline"
          >
            Refresh menu
          </button>
        </>
      )}

      <MenuItemForm
        open={formOpen}
        mode={formMode}
        initial={editing}
        categories={categories}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSubmit={submitForm}
      />
      <MenuCategoryManager
        open={catOpen}
        categories={categories}
        countFor={categoryItemCount}
        onClose={() => { setCatOpen(false); }}
        onSave={handleCatSave}
        onToggle={handleCatToggle}
        onDelete={handleCatDelete}
      />

      <Dialog
        open={deleting !== null}
        onClose={() => { setDeleting(null); }}
        title={deleting ? `Delete ${deleting.name}?` : 'Delete item'}
        description="Permanently removes the item. If it appears in historical orders the backend may reject the deletion."
      >
        <p className="type-body text-muted">
          <strong className="text-foreground">{deleting?.name}</strong> will be permanently removed.
          Past orders keep their snapshots, but the item itself will be gone.
        </p>
        <div className="mt-4 flex gap-2">
          <Button
            variant="outline"
            size="md"
            onClick={() => { setDeleting(null); }}
            className="flex-1"
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            size="md"
            onClick={executeDelete}
            className="flex-1"
          >
            <Trash2 className="size-4" aria-hidden />
            Delete item
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

function RowActions({
  item,
  onEdit,
  onToggle,
  onArchive,
  onDelete,
}: {
  item: MenuItem;
  onEdit: () => void;
  onToggle: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  const btn =
    'flex h-9 flex-1 items-center justify-center gap-1 rounded-xl text-[0.8125rem] font-semibold transition-colors';
  return (
    <div className="flex gap-1.5" role="group" aria-label={`Actions for ${item.name}`}>
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Edit ${item.name}`}
        title="Edit"
        className={`${btn} bg-cream-100 text-espresso-700 hover:bg-cream-200`}
      >
        <Pencil className="size-4" aria-hidden />
        <span className="hidden xl:inline">Edit</span>
      </button>
      <button
        type="button"
        onClick={onToggle}
        aria-label={item.isAvailable ? `Mark ${item.name} sold out` : `Mark ${item.name} available`}
        aria-pressed={item.isAvailable}
        title="Toggle availability"
        className={`${btn} bg-cream-100 text-espresso-700 hover:bg-cream-200`}
      >
        <Power className="size-4" aria-hidden />
        <span className="hidden xl:inline">{item.isAvailable ? 'Sold out' : 'Available'}</span>
      </button>
      {item.isAvailable && (
        <button
          type="button"
          onClick={onArchive}
          aria-label={`Archive ${item.name}`}
          title="Archive (mark as unavailable)"
          className={`${btn} bg-cream-100 text-espresso-700 hover:bg-cream-200`}
        >
          <Archive className="size-4" aria-hidden />
          <span className="hidden xl:inline">Archive</span>
        </button>
      )}
      <button
        type="button"
        onClick={onDelete}
        aria-label={`Delete ${item.name}`}
        title="Delete"
        className={`${btn} bg-error-bg text-error hover:brightness-95`}
      >
        <Trash2 className="size-4" aria-hidden />
      </button>
    </div>
  );
}
