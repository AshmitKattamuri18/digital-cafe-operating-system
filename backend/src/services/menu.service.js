const MenuItem = require('../models/MenuItem');
const MenuCategory = require('../models/MenuCategory');

class NotFoundError extends Error {
  constructor(message, code) {
    super(message);
    this.statusCode = 404;
    this.code = code;
  }
}

function serializeItem(item) {
  // Never expose food_cost to the customer — that's internal margin data
  // Person 2's owner analytics reads, not something the public menu API returns.
  return {
    id: item.id,
    categoryId: item.category_id,
    name: item.name,
    description: item.description,
    imageUrl: item.image_url,
    price: Number(item.price),
    isVeg: item.is_veg,
    prepTimeMinutes: item.prep_time_minutes,
    badge: item.badge,
    isAvailable: item.is_available,
  };
}

async function listMenu(restaurantId, filters) {
  const items = await MenuItem.listByRestaurant(restaurantId, filters);
  return items.map(serializeItem);
}

async function listCategories(restaurantId) {
  const categories = await MenuCategory.listByRestaurant(restaurantId);
  return categories.map((c) => ({ id: c.id, name: c.name, sortOrder: c.sort_order }));
}

async function getItemDetail(itemId) {
  const item = await MenuItem.findById(itemId);
  if (!item) throw new NotFoundError('Menu item not found', 'MENU_ITEM_NOT_FOUND');
  return serializeItem(item);
}

async function checkAvailability(itemId) {
  const item = await MenuItem.findById(itemId);
  if (!item) throw new NotFoundError('Menu item not found', 'MENU_ITEM_NOT_FOUND');
  return { itemId: item.id, isAvailable: item.is_available };
}

module.exports = { listMenu, listCategories, getItemDetail, checkAvailability, NotFoundError };
