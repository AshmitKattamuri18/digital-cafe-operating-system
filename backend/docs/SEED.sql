-- Run after DB_SCHEMA.sql: psql "$DATABASE_URL" -f docs/SEED.sql
-- Gives you real IDs to hit endpoints against while building Phases 3-11.

INSERT INTO restaurants (id, name, address, gst_number)
VALUES ('11111111-1111-1111-1111-111111111111', 'Test Restaurant', 'Hyderabad, India', '36ABCDE1234F1Z5');

INSERT INTO tables (restaurant_id, table_number, qr_token) VALUES
  ('11111111-1111-1111-1111-111111111111', 1, 'table-1-qr-token'),
  ('11111111-1111-1111-1111-111111111111', 2, 'table-2-qr-token'),
  ('11111111-1111-1111-1111-111111111111', 3, 'table-3-qr-token');

INSERT INTO menu_categories (id, restaurant_id, name, sort_order) VALUES
  ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'Starters', 1),
  ('33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', 'Main Course', 2),
  ('44444444-4444-4444-4444-444444444444', '11111111-1111-1111-1111-111111111111', 'Beverages', 3);

INSERT INTO menu_items (restaurant_id, category_id, name, description, price, food_cost, is_veg, prep_time_minutes) VALUES
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'Paneer Tikka', 'Grilled cottage cheese skewers', 220.00, 90.00, true, 15),
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'Chicken 65', 'Spicy fried chicken bites', 250.00, 110.00, false, 15),
  ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', 'Veg Biryani', 'Aromatic basmati rice with vegetables', 180.00, 70.00, true, 20),
  ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', 'Butter Chicken', 'Creamy tomato-based curry', 280.00, 120.00, false, 20),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444444', 'Water Bottle', 'Packaged drinking water', 20.00, 0.00, true, 1);
