// Owner menu management service.
// All values are server-derived. restaurantId always from req.user, never from client.

const { Prisma } = require('@prisma/client');
const prisma = require('../config/db');
const AppError = require('../utils/AppError');

const toNumber = (decimal) => (decimal == null ? null : Number(decimal));

// --- helpers ---------------------------------------------------------------

async function getRestaurantId(userRestaurantId) {
  // Single-café: always use the authenticated user's restaurant.
  // No client-supplied restaurantId is ever accepted.
  // Validate the restaurant exists to give a clear 404 instead of a raw DB error.
  const restaurant = await prisma.restaurant.findFirst({ where: { id: userRestaurantId } });
  if (!restaurant) throw new AppError('Café not configured.', 500);
  return userRestaurantId;
}

async function resolveCategory(categoryId, restaurantId) {
  const cat = await prisma.menuCategory.findFirst({
    where: { id: categoryId, restaurantId },
  });
  if (!cat) throw new AppError('Category not found.', 404);
  return cat;
}

async function resolveMenuItem(itemId, restaurantId) {
  const item = await prisma.menuItem.findFirst({
    where: { id: itemId, restaurantId },
    include: { category: { select: { name: true } } },
  });
  if (!item) throw new AppError('Menu item not found.', 404);
  return item;
}

// --- categories ------------------------------------------------------------

async function createCategory({ restaurantId, name, description, displayOrder }) {
  // Prevent duplicate names within the café
  const existing = await prisma.menuCategory.findFirst({
    where: { restaurantId, name },
  });
  if (existing) {
    throw new AppError(`Category "${name}" already exists.`, 409);
  }

  const category = await prisma.menuCategory.create({
    data: {
      restaurantId,
      name: name.trim(),
      description: description?.trim() ?? null,
      displayOrder: displayOrder ?? 0,
    },
  });
  return category;
}

async function listCategories({ restaurantId }) {
  const categories = await prisma.menuCategory.findMany({
    where: { restaurantId },
    orderBy: [{ isActive: 'desc' }, { displayOrder: 'asc' }, { name: 'asc' }],
    include: {
      _count: { select: { items: { where: { isAvailable: true } } } },
    },
  });
  return categories.map((c) => ({
    id: c.id,
    name: c.name,
    description: c.description,
    displayOrder: c.displayOrder,
    isActive: c.isActive,
    itemCount: c._count.items,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  }));
}

async function updateCategory({ restaurantId, categoryId, data }) {
  await resolveCategory(categoryId, restaurantId);

  // Prevent name collision with another category
  if (data.name !== undefined) {
    const existing = await prisma.menuCategory.findFirst({
      where: { restaurantId, name: data.name.trim(), id: { not: categoryId } },
    });
    if (existing) throw new AppError(`Category "${data.name}" already exists.`, 409);
  }

  const updateData = {};
  if (data.name !== undefined) updateData.name = data.name.trim();
  if (data.description !== undefined) updateData.description = data.description?.trim() ?? null;
  if (data.displayOrder !== undefined) updateData.displayOrder = data.displayOrder;
  if (data.isActive !== undefined) updateData.isActive = data.isActive;

  const category = await prisma.menuCategory.update({
    where: { id: categoryId },
    data: updateData,
  });
  return category;
}

async function deleteCategory({ restaurantId, categoryId }) {
  await resolveCategory(categoryId, restaurantId);

  // Guard: DB-level onDelete: Restrict blocks deletion while items exist.
  // We do a pre-check to give a cleaner 409 instead of a raw DB error.
  const itemCount = await prisma.menuItem.count({ where: { categoryId } });
  if (itemCount > 0) {
    throw new AppError(
      `Cannot delete category: ${itemCount} item(s) are assigned to it. Remove or reassign them first.`,
      409
    );
  }

  await prisma.menuCategory.delete({ where: { id: categoryId } });
}

// --- menu items ------------------------------------------------------------

async function createItem({ restaurantId, categoryId, name, description, image, isVeg, sellingPrice, foodCost, preparationTime, isAvailable, badge }) {
  // Service-level guard: validator only runs on HTTP paths.
  if (sellingPrice <= 0) throw new AppError('sellingPrice must be a positive number.', 400);

  await resolveCategory(categoryId, restaurantId);

  // Prevent duplicate names within a category
  const existing = await prisma.menuItem.findFirst({
    where: { categoryId, name: name.trim() },
  });
  if (existing) {
    throw new AppError(`Item "${name}" already exists in this category.`, 409);
  }

  const item = await prisma.menuItem.create({
    data: {
      restaurantId,
      categoryId,
      name: name.trim(),
      description: description?.trim() ?? null,
      image: image ?? null,
      isVeg,
      sellingPrice: new Prisma.Decimal(sellingPrice.toFixed(2)),
      foodCost: foodCost !== undefined ? new Prisma.Decimal(foodCost.toFixed(2)) : new Prisma.Decimal(0),
      preparationTime,
      isAvailable: isAvailable ?? true,
      badge: badge ?? null,
    },
  });

  return toItemPayload(item);
}

async function listItems({ restaurantId, categoryId, isAvailable }) {
  const where = { restaurantId };
  if (categoryId) where.categoryId = categoryId;
  if (isAvailable !== undefined) where.isAvailable = isAvailable;

  const items = await prisma.menuItem.findMany({
    where,
    orderBy: [{ category: { displayOrder: 'asc' } }, { name: 'asc' }],
    include: {
      category: { select: { id: true, name: true } },
    },
  });

  return items.map(toItemPayload);
}

async function getItem({ restaurantId, itemId }) {
  const item = await resolveMenuItem(itemId, restaurantId);
  return toItemPayload(item);
}

async function updateItem({ restaurantId, itemId, data }) {
  const item = await resolveMenuItem(itemId, restaurantId);

  // Service-level guard: validator only runs on HTTP paths.
  if (data.sellingPrice !== undefined && data.sellingPrice <= 0) {
    throw new AppError('sellingPrice must be a positive number.', 400);
  }

  if (data.categoryId !== undefined && data.categoryId !== item.categoryId) {
    // Validate the new category belongs to this restaurant
    await resolveCategory(data.categoryId, restaurantId);
    // Prevent name collision in the target category
    const existing = await prisma.menuItem.findFirst({
      where: { categoryId: data.categoryId, name: (data.name ?? item.name).trim(), id: { not: itemId } },
    });
    if (existing) throw new AppError(`Item "${data.name ?? item.name}" already exists in the target category.`, 409);
  }

  if (data.name !== undefined) {
    const targetCategory = data.categoryId ?? item.categoryId;
    const existing = await prisma.menuItem.findFirst({
      where: { categoryId: targetCategory, name: data.name.trim(), id: { not: itemId } },
    });
    if (existing) throw new AppError(`Item "${data.name}" already exists in this category.`, 409);
  }

  const updateData = {};
  if (data.categoryId !== undefined) updateData.categoryId = data.categoryId;
  if (data.name !== undefined) updateData.name = data.name.trim();
  if (data.description !== undefined) updateData.description = data.description?.trim() ?? null;
  if (data.image !== undefined) updateData.image = data.image ?? null;
  if (data.isVeg !== undefined) updateData.isVeg = data.isVeg;
  if (data.sellingPrice !== undefined) updateData.sellingPrice = new Prisma.Decimal(data.sellingPrice.toFixed(2));
  if (data.foodCost !== undefined) updateData.foodCost = data.foodCost === null ? new Prisma.Decimal(0) : new Prisma.Decimal(data.foodCost.toFixed(2));
  if (data.preparationTime !== undefined) updateData.preparationTime = data.preparationTime;
  if (data.isAvailable !== undefined) updateData.isAvailable = data.isAvailable;
  if (data.badge !== undefined) updateData.badge = data.badge ?? null;

  const updated = await prisma.menuItem.update({
    where: { id: itemId },
    data: updateData,
    include: { category: { select: { id: true, name: true } } },
  });

  return toItemPayload(updated);
}

async function deleteItem({ restaurantId, itemId }) {
  const item = await resolveMenuItem(itemId, restaurantId);

  // Check if this item has been used in historical orders
  const orderItemCount = await prisma.orderItem.count({ where: { menuItemId: itemId } });
  if (orderItemCount > 0) {
    throw new AppError(
      `Cannot delete: this item has been used in ${orderItemCount} historical order(s). Set it as unavailable instead.`,
      409
    );
  }

  await prisma.menuItem.delete({ where: { id: itemId } });
}

// --- serializers -----------------------------------------------------------

function toItemPayload(item) {
  return {
    id: item.id,
    categoryId: item.categoryId,
    category: item.category ? { id: item.category.id, name: item.category.name } : undefined,
    name: item.name,
    description: item.description,
    image: item.image,
    isVeg: item.isVeg,
    sellingPrice: toNumber(item.sellingPrice),
    foodCost: toNumber(item.foodCost),
    preparationTime: item.preparationTime,
    isAvailable: item.isAvailable,
    badge: item.badge,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

module.exports = {
  createCategory,
  listCategories,
  updateCategory,
  deleteCategory,
  createItem,
  listItems,
  getItem,
  updateItem,
  deleteItem,
};
