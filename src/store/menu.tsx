import * as React from "react";
import type { MenuCategory, MenuItem } from "../types";
import {
  archiveMenuItem,
  categoryItemCount,
  getLiveCategories,
  getLiveItems,
  resetMenuRegistry,
  saveCategory,
  saveMenuItem,
  setCategoryActive,
  setItemAvailability,
  subscribeMenu,
} from "../services/menuRegistry";
import { useToast } from "../components/ui/Toast";

/* Menu state for owner management + customer menu. Thin React binding over
   the menu registry — all reads/writes go through the service so backend
   replacement touches one module. */

interface MenuContextValue {
  items: MenuItem[];
  categories: MenuCategory[];
  /** Owner view: includes archived items + inactive categories. */
  allItems: MenuItem[];
  allCategories: MenuCategory[];
  saveItem: (input: Omit<MenuItem, "id"> & { id?: string }) => MenuItem;
  toggleAvailability: (id: string) => void;
  archiveItem: (id: string, archived: boolean) => void;
  saveCategory: (input: Omit<MenuCategory, "id" | "sortOrder"> & { id?: string }) => MenuCategory;
  toggleCategory: (id: string) => void;
  countForCategory: (categoryId: string) => number;
  resetMenu: () => void;
}

const MenuContext = React.createContext<MenuContextValue | null>(null);

export function useMenu(): MenuContextValue {
  const ctx = React.useContext(MenuContext);
  if (!ctx) throw new Error("useMenu must be used inside MenuProvider");
  return ctx;
}

export function MenuProvider({ children }: { children: React.ReactNode }) {
  const [, setTick] = React.useState(0);
  const { notify } = useToast();

  React.useEffect(() => {
    return subscribeMenu(() => {
      setTick((t) => t + 1);
    });
  }, []);

  const value = React.useMemo<MenuContextValue>(
    () => ({
      items: getLiveItems(),
      categories: getLiveCategories(),
      allItems: getLiveItems(true),
      allCategories: getLiveCategories(true),
      saveItem: (input) => {
        const saved = saveMenuItem(input);
        notify("success", input.id ? "Menu item updated" : "Menu item added", saved.name);
        return saved;
      },
      toggleAvailability: (id) => {
        const current = getLiveItems(true).find((m) => m.id === id);
        if (!current) return;
        setItemAvailability(id, !current.isAvailable);
        notify(
          "info",
          `${current.name} is now ${current.isAvailable ? "sold out" : "available"}`,
          current.isAvailable ? "Hidden from ordering, still visible." : "Back on the customer menu.",
        );
      },
      archiveItem: (id, archived) => {
        const current = getLiveItems(true).find((m) => m.id === id);
        archiveMenuItem(id, archived);
        notify("info", archived ? "Item archived" : "Item restored", current?.name ?? "");
      },
      saveCategory: (input) => {
        const saved = saveCategory(input);
        notify("success", input.id ? "Category updated" : "Category added", saved.name);
        return saved;
      },
      toggleCategory: (id) => {
        const current = getLiveCategories(true).find((c) => c.id === id);
        if (!current) return;
        setCategoryActive(id, current.isActive === false);
        notify("info", `Category ${current.isActive === false ? "activated" : "deactivated"}`, current.name);
      },
      countForCategory: (categoryId) => categoryItemCount(categoryId),
      resetMenu: () => {
        resetMenuRegistry();
        notify("info", "Menu reset", "Restored the seed catalogue.");
      },
    }),
    [notify],
  );

  return <MenuContext.Provider value={value}>{children}</MenuContext.Provider>;
}
