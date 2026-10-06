import type { MenuCategory, MenuItem } from "../types";
import { menuCategories, menuItems } from "../data/menu";

/* Live menu registry — the single source of truth for items + categories.
   Seeded from static data/menu, persisted to localStorage so owner edits
   survive reloads, and read by customer menu, cart validation, kitchen prep
   estimates and product reports alike. A backend replaces the load/save
   functions; every consumer keeps calling the same getters. */

const KEY = "brewbean:menu-registry/v1";

interface RegistryState {
  items: MenuItem[];
  categories: MenuCategory[];
}

type Listener = () => void;
const listeners = new Set<Listener>();

function load(): RegistryState {
  const seed: RegistryState = {
    items: menuItems.map((m) => ({ ...m })),
    categories: menuCategories.map((c) => ({ ...c, isActive: c.isActive ?? true })),
  };
  try {
    if (typeof window === "undefined") return seed;
    const raw = window.sessionStorage.getItem(KEY) ?? window.localStorage.getItem(KEY);
    if (!raw) return seed;
    const parsed = JSON.parse(raw) as Partial<RegistryState>;
    return {
      items: Array.isArray(parsed.items) && parsed.items.length > 0 ? parsed.items : seed.items,
      categories:
        Array.isArray(parsed.categories) && parsed.categories.length > 0 ? parsed.categories : seed.categories,
    };
  } catch {
    return seed;
  }
}

let state: RegistryState = load();

function persist(): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
    window.sessionStorage.removeItem(KEY);
  } catch {
    // storage unavailable — registry still works in memory
  }
  for (const fn of listeners) fn();
}

function slug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 40) || "item"
  );
}

export function subscribeMenu(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Customer-facing items: not archived and in an active category. */
export function getLiveItems(includeArchived = false): MenuItem[] {
  const activeCats = new Set(state.categories.filter((c) => c.isActive !== false).map((c) => c.id));
  return state.items.filter(
    (m) => (includeArchived || !m.archived) && (includeArchived || activeCats.has(m.categoryId)),
  );
}

export function getLiveCategories(includeInactive = false): MenuCategory[] {
  const cats = includeInactive ? state.categories : state.categories.filter((c) => c.isActive !== false);
  return [...cats].sort((a, b) => a.sortOrder - b.sortOrder);
}

export function findLiveItem(id: string): MenuItem | undefined {
  return state.items.find((m) => m.id === id);
}

export function saveMenuItem(input: Omit<MenuItem, "id"> & { id?: string }): MenuItem {
  const existing = input.id ? state.items.find((m) => m.id === input.id) : undefined;
  if (existing) {
    const updated = { ...existing, ...input, id: existing.id };
    state = { ...state, items: state.items.map((m) => (m.id === existing.id ? updated : m)) };
    persist();
    return updated;
  }
  const created: MenuItem = { ...input, id: `m-${slug(input.name)}-${Date.now().toString(36)}` };
  state = { ...state, items: [...state.items, created] };
  persist();
  return created;
}

export function setItemAvailability(id: string, available: boolean): void {
  state = { ...state, items: state.items.map((m) => (m.id === id ? { ...m, isAvailable: available } : m)) };
  persist();
}

export function archiveMenuItem(id: string, archived: boolean): void {
  state = { ...state, items: state.items.map((m) => (m.id === id ? { ...m, archived } : m)) };
  persist();
}

export function saveCategory(input: Omit<MenuCategory, "id" | "sortOrder"> & { id?: string }): MenuCategory {
  const existing = input.id ? state.categories.find((c) => c.id === input.id) : undefined;
  if (existing) {
    const updated = { ...existing, ...input, id: existing.id };
    state = { ...state, categories: state.categories.map((c) => (c.id === existing.id ? updated : c)) };
    persist();
    return updated;
  }
  const order = Math.max(0, ...state.categories.map((c) => c.sortOrder)) + 1;
  const created: MenuCategory = { ...input, id: `c-${slug(input.name)}`, sortOrder: order, isActive: true };
  state = { ...state, categories: [...state.categories, created] };
  persist();
  return created;
}

export function setCategoryActive(id: string, active: boolean): void {
  state = { ...state, categories: state.categories.map((c) => (c.id === id ? { ...c, isActive: active } : c)) };
  persist();
}

export function categoryItemCount(categoryId: string): number {
  return state.items.filter((m) => m.categoryId === categoryId && !m.archived).length;
}

export function replaceMenuRegistry(items: MenuItem[], categories: MenuCategory[]): void {
  state = {
    items: items.map((item) => ({ ...item })),
    categories: categories.map((category) => ({
      ...category,
      isActive: category.isActive ?? true,
    })),
  };
  persist();
}

export function resetMenuRegistry(): void {
  try {
    window.localStorage.removeItem(KEY);
    window.sessionStorage.removeItem(KEY);
  } catch {
    // ignore
  }
  state = load();
  for (const fn of listeners) fn();
}
