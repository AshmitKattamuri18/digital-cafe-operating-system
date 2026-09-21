import * as React from 'react';
import { get, post, patch, del, isApiError } from '../lib/api';
import { useSocket } from '../hooks/useSocket';
import { SOCKET_EVENTS } from '../hooks/socketEvents';

// ── Backend DTOs ──────────────────────────────────────────────

export interface BackendMenuCategory {
  id: string;
  name: string;
  description: string | null;
  displayOrder: number;
  isActive: boolean;
  itemCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface BackendMenuCategoryBrief {
  id: string;
  name: string;
}

export interface BackendMenuItem {
  id: string;
  categoryId: string;
  category: BackendMenuCategoryBrief | undefined;
  name: string;
  description: string | null;
  image: string | null;
  isVeg: boolean;
  sellingPrice: number;
  foodCost: number | null;
  preparationTime: number;
  isAvailable: boolean;
  badge: string | null;
  createdAt: string;
  updatedAt: string;
}

// ── Frontend view models ──────────────────────────────────────

export interface MenuCategory {
  id: string;
  name: string;
  description: string | undefined;
  sortOrder: number;
  isActive: boolean;
  itemCount: number;
}

export interface MenuItem {
  id: string;
  categoryId: string;
  categoryName: string;
  name: string;
  description: string;
  price: number;
  dietary: 'veg' | 'non_veg' | 'vegan' | 'egg';
  tags: string[];
  isAvailable: boolean;
  isBestseller?: boolean;
  prepTimeMins: number;
  imageUrl?: string;
  foodCost?: number;
  badge?: string;
  archived?: boolean;
}

export interface MenuItemDraft {
  name: string;
  description: string;
  categoryId: string;
  price: number;
  foodCost: number | undefined;
  prepTimeMins: number;
  dietary: 'veg' | 'non_veg' | 'vegan' | 'egg';
  badge: string | undefined;
  isAvailable: boolean;
  imageUrl?: string;
}

// ── Mapping helpers ───────────────────────────────────────────

function backendCategoryToFrontend(cat: BackendMenuCategory): MenuCategory {
  return {
    id: cat.id,
    name: cat.name,
    description: cat.description ?? undefined,
    sortOrder: cat.displayOrder,
    isActive: cat.isActive,
    itemCount: cat.itemCount,
  };
}

function backendItemToFrontend(item: BackendMenuItem): MenuItem {
  const dietary: 'veg' | 'non_veg' | 'vegan' | 'egg' =
    item.isVeg ? 'veg' : 'non_veg';

  return {
    id: item.id,
    categoryId: item.categoryId,
    categoryName: item.category?.name ?? 'Unknown',
    name: item.name,
    description: item.description ?? '',
    price: item.sellingPrice,
    dietary,
    tags: item.badge ? [item.badge] : [],
    isAvailable: item.isAvailable,
    isBestseller: item.badge === 'Bestseller',
    prepTimeMins: item.preparationTime,
    imageUrl: item.image ?? undefined,
    foodCost: item.foodCost ?? undefined,
    badge: item.badge ?? undefined,
  };
}

/** Convert frontend draft to backend create/update payload. */
function draftToBackendPayload(draft: MenuItemDraft): {
  categoryId: string;
  name: string;
  description: string;
  image: string | null;
  isVeg: boolean;
  sellingPrice: number;
  foodCost: number | null;
  preparationTime: number;
  isAvailable: boolean;
  badge: string | null;
} {
  return {
    categoryId: draft.categoryId,
    name: draft.name,
    description: draft.description || '',
    image: draft.imageUrl || null,
    isVeg: draft.dietary === 'veg',
    sellingPrice: draft.price,
    foodCost: draft.foodCost ?? null,
    preparationTime: Math.max(1, Math.round(draft.prepTimeMins)),
    isAvailable: draft.isAvailable,
    badge: draft.badge ?? null,
  };
}

// ── Hook ──────────────────────────────────────────────────────

export function useOwnerMenu(): {
  categories: MenuCategory[];
  items: MenuItem[];
  loading: boolean;
  error: string | null;
  refetch: () => void;
  createCategory: (name: string, description?: string) => Promise<void>;
  updateCategory: (id: string, name?: string, description?: string, isActive?: boolean) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  createItem: (draft: MenuItemDraft) => Promise<void>;
  updateItem: (id: string, draft: MenuItemDraft) => Promise<void>;
  toggleItemAvailability: (id: string, available: boolean) => Promise<void>;
  deleteItem: (id: string) => Promise<void>;
  getCategoryName: (id: string) => string;
} {
  const { socket, on, off } = useSocket();
  const [categories, setCategories] = React.useState<MenuCategory[]>([]);
  const [items, setItems] = React.useState<MenuItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [cycle, setCycle] = React.useState(0);

  const fetchAll = React.useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [catRes, itemRes] = await Promise.all([
        get<{ categories: BackendMenuCategory[] }>('/api/menu/categories'),
        get<{ items: BackendMenuItem[] }>('/api/menu/items'),
      ]);
      setCategories(catRes.categories.map(backendCategoryToFrontend));
      setItems(itemRes.items.map(backendItemToFrontend));
    } catch (e) {
      setError(isApiError(e) ? e.message : 'Failed to load menu.');
    } finally {
      setLoading(false);
    }
  }, [cycle]);

  React.useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Realtime: MENU_UPDATED
  React.useEffect(() => {
    if (!socket) return;

    const handleMenuUpdated = (payload: unknown) => {
      const data = payload as {
        type?: 'category' | 'item';
        action?: 'created' | 'updated' | 'deleted';
        category?: BackendMenuCategory;
        categoryId?: string;
        item?: BackendMenuItem;
        itemId?: string;
      } | null;
      if (!data) return;
      setCycle((c) => c + 1);
    };

    on(SOCKET_EVENTS.MENU_UPDATED, handleMenuUpdated);
    return () => {
      off(SOCKET_EVENTS.MENU_UPDATED, handleMenuUpdated);
    };
  }, [socket, on, off]);

  // Realtime: MENU_AVAILABILITY_CHANGED — refresh items on availability toggle
  React.useEffect(() => {
    if (!socket) return;

    const handleAvailabilityChanged = (payload: unknown) => {
      const data = payload as { itemId?: string; isAvailable?: boolean } | null;
      if (!data || !data.itemId) return;
      // Mark that items need refresh — cycle triggers full refetch
      setCycle((c) => c + 1);
    };

    on(SOCKET_EVENTS.MENU_AVAILABILITY_CHANGED, handleAvailabilityChanged);
    return () => {
      off(SOCKET_EVENTS.MENU_AVAILABILITY_CHANGED, handleAvailabilityChanged);
    };
  }, [socket, on, off]);

  const refetch = React.useCallback(() => {
    setCycle((c) => c + 1);
  }, []);

  // ── Category operations ─────────────────────────────────────

  const createCategory = React.useCallback(async (name: string, description?: string) => {
    try {
      await post<{ category: BackendMenuCategory }>('/api/menu/categories', {
        name,
        description,
      });
      setCycle((c) => c + 1);
    } catch (e) {
      setError(isApiError(e) ? e.message : 'Failed to create category.');
      throw e;
    }
  }, []);

  const updateCategory = React.useCallback(async (id: string, name?: string, description?: string, isActive?: boolean) => {
    try {
      await patch<{ category: BackendMenuCategory }>(`/api/menu/categories/${id}`, {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
        ...(isActive !== undefined && { isActive }),
      });
      setCycle((c) => c + 1);
    } catch (e) {
      setError(isApiError(e) ? e.message : 'Failed to update category.');
      throw e;
    }
  }, []);

  const deleteCategory = React.useCallback(async (id: string) => {
    try {
      await del(`/api/menu/categories/${id}`);
      setCycle((c) => c + 1);
    } catch (e) {
      setError(isApiError(e) ? e.message : 'Failed to delete category.');
      throw e;
    }
  }, []);

  // ── Item operations ─────────────────────────────────────────

  const createItem = React.useCallback(async (draft: MenuItemDraft) => {
    try {
      const payload = draftToBackendPayload(draft);
      await post<{ item: BackendMenuItem }>('/api/menu/items', payload);
      setCycle((c) => c + 1);
    } catch (e) {
      setError(isApiError(e) ? e.message : 'Failed to create item.');
      throw e;
    }
  }, []);

  const updateItem = React.useCallback(async (id: string, draft: MenuItemDraft) => {
    try {
      const payload = draftToBackendPayload(draft);
      await patch<{ item: BackendMenuItem }>(`/api/menu/items/${id}`, payload);
      setCycle((c) => c + 1);
    } catch (e) {
      setError(isApiError(e) ? e.message : 'Failed to update item.');
      throw e;
    }
  }, []);

  const toggleItemAvailability = React.useCallback(async (id: string, available: boolean) => {
    try {
      await patch<{ item: BackendMenuItem }>(`/api/menu/items/${id}`, { isAvailable: available });
      setCycle((c) => c + 1);
    } catch (e) {
      setError(isApiError(e) ? e.message : 'Failed to update availability.');
      throw e;
    }
  }, []);

  const deleteItem = React.useCallback(async (id: string) => {
    try {
      await del(`/api/menu/items/${id}`);
      setCycle((c) => c + 1);
    } catch (e) {
      setError(isApiError(e) ? e.message : 'Failed to delete item. It may be referenced by historical orders.');
      throw e;
    }
  }, []);

  const getCategoryName = React.useCallback((id: string) => {
    return categories.find((c) => c.id === id)?.name ?? 'Unknown';
  }, [categories]);

  return {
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
    getCategoryName,
  };
}
