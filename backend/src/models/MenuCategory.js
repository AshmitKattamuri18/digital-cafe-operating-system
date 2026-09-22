const { query } = require('../config/database');

async function listByRestaurant(restaurantId) {
  const { rows } = await query(
    'SELECT * FROM "MenuCategory" WHERE "restaurantId" = $1 ORDER BY "displayOrder", "name"',
    [restaurantId]
  );
  return rows;
}

module.exports = { listByRestaurant };
