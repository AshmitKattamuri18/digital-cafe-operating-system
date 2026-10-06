const { query } = require('../config/database');

async function listByRestaurant(restaurantId) {
  const { rows } = await query(
    'SELECT * FROM menu_categories WHERE restaurant_id = $1 ORDER BY sort_order, name',
    [restaurantId]
  );
  return rows;
}

module.exports = { listByRestaurant };
