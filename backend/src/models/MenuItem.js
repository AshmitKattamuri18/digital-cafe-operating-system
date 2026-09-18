const { query } = require('../config/database');

// filters: { categoryId, isVeg, search, minPrice, maxPrice }
async function listByRestaurant(restaurantId, filters = {}) {
  const conditions = ['restaurant_id = $1', 'is_available = true'];
  const params = [restaurantId];

  if (filters.categoryId) {
    params.push(filters.categoryId);
    conditions.push(`category_id = $${params.length}`);
  }

  if (typeof filters.isVeg === 'boolean') {
    params.push(filters.isVeg);
    conditions.push(`is_veg = $${params.length}`);
  }

  if (filters.search) {
    params.push(`%${filters.search}%`);
    conditions.push(`name ILIKE $${params.length}`);
  }

  if (typeof filters.minPrice === 'number') {
    params.push(filters.minPrice);
    conditions.push(`price >= $${params.length}`);
  }

  if (typeof filters.maxPrice === 'number') {
    params.push(filters.maxPrice);
    conditions.push(`price <= $${params.length}`);
  }

  const { rows } = await query(
    `SELECT * FROM menu_items WHERE ${conditions.join(' AND ')} ORDER BY name`,
    params
  );

  return rows;
}

async function findById(id) {
  const { rows } = await query(
    'SELECT * FROM menu_items WHERE id = $1',
    [id]
  );

  return rows[0] || null;
}

// Used at order-creation time (Phase 5) to reject unavailable items.
async function isAvailable(id) {
  const item = await findById(id);
  return !!item && item.is_available === true;
}

module.exports = {
  listByRestaurant,
  findById,
  isAvailable,
};
