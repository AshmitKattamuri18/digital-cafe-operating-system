import { useCallback, useEffect, useState } from 'react';
import type { MenuCategory, MenuItem } from '../types';
import { get, isApiError } from '../lib/api';
import { replaceMenuRegistry } from '../services/menuRegistry';

// Backend response shapes (mirror of GET /api/customer/menu)
interface BackendMenuItem {
  id: string;
  name: string;
  description: string | null;
  image: string | null;
  isVeg: boolean;
  sellingPrice: number;
  preparationTime: number | null;
  isAvailable: boolean;
  badge: string | null;
}

interface BackendMenuCategory {
  id: string;
  name: string;
  description: string | null;
  displayOrder: number;
  items: BackendMenuItem[];
}

interface MenuResponse {
  success: boolean;
  message: string;
  categories: BackendMenuCategory[];
  count: number;
}

function toMenuItem(item: BackendMenuItem, categoryId: string): MenuItem {
  return {
    id: item.id,
    categoryId,
    name: item.name,
    description: item.description ?? '',
    price: item.sellingPrice,
    dietary: item.isVeg ? ('veg' as const) : ('non_veg' as const),
    tags: item.badge ? [item.badge] : [],
    isAvailable: item.isAvailable,
    isBestseller: item.badge === 'Bestseller',
    prepTimeMins: item.preparationTime ?? 0,
    imageUrl: item.image ?? undefined,
    badge: item.badge ? item.badge : undefined,
  };
}

function toMenuCategory(cat: BackendMenuCategory): MenuCategory {
  return {
    id: cat.id,
    name: cat.name,
    description: cat.description ?? undefined,
    sortOrder: cat.displayOrder,
  };
}

export function useCustomerMenu() {
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchMenu = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await get<MenuResponse>('/api/customer/menu');
      const nextCategories = res.categories.map(toMenuCategory);
      const nextItems = res.categories.flatMap(c => c.items.map(i => toMenuItem(i, c.id)));

      setCategories(nextCategories);
      setItems(nextItems);
      replaceMenuRegistry(nextItems, nextCategories);
    } catch (err) {
      if (isApiError(err)) {
        setError(err.message);
      } else {
        setError('Failed to load menu. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMenu();
  }, [fetchMenu]);

  return { categories, items, loading, error, refetch: fetchMenu };
}
