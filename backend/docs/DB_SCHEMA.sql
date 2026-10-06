-- ============================================================
-- Restaurant OS — Shared DB Schema (Phase 0)
-- Agree on this together before either of you writes model code.
-- Run as-is to bootstrap a fresh Postgres database.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto"; -- for gen_random_uuid()

-- ---------- Enums ----------
CREATE TYPE user_role AS ENUM ('OWNER', 'KITCHEN');

CREATE TYPE table_status AS ENUM (
  'AVAILABLE', 'OCCUPIED', 'ORDERING', 'PREPARING',
  'READY', 'PAYMENT_PENDING', 'PAID'
);

CREATE TYPE order_status AS ENUM (
  'ORDER_PLACED', 'KITCHEN_RECEIVED', 'PREPARING',
  'READY', 'SERVED', 'CANCELLED'
);

CREATE TYPE payment_status AS ENUM (
  'INITIATED', 'PENDING', 'SUCCESSFUL', 'FAILED', 'CANCELLED'
);

CREATE TYPE expense_category AS ENUM (
  'INGREDIENTS', 'ELECTRICITY', 'GAS', 'STAFF_SALARY',
  'RENT', 'PACKAGING', 'MAINTENANCE', 'OTHER'
);

-- ---------- Core ----------
CREATE TABLE restaurants (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          VARCHAR(150) NOT NULL,
  address       TEXT,
  gst_number    VARCHAR(20),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id  UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  name           VARCHAR(100) NOT NULL,
  email          VARCHAR(150) UNIQUE NOT NULL,
  password_hash  VARCHAR(255) NOT NULL,
  role           user_role NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE tables (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id  UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  table_number   INT NOT NULL,
  qr_token       VARCHAR(64) UNIQUE NOT NULL,
  status         table_status NOT NULL DEFAULT 'AVAILABLE',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, table_number)
);

-- ---------- Menu ----------
CREATE TABLE menu_categories (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id  UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  name           VARCHAR(100) NOT NULL,
  sort_order     INT NOT NULL DEFAULT 0
);

CREATE TABLE menu_items (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id     UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  category_id       UUID REFERENCES menu_categories(id) ON DELETE SET NULL,
  name              VARCHAR(150) NOT NULL,
  description       TEXT,
  image_url         TEXT,
  price             NUMERIC(10,2) NOT NULL,
  food_cost         NUMERIC(10,2) NOT NULL DEFAULT 0,
  is_veg            BOOLEAN NOT NULL DEFAULT true,
  prep_time_minutes INT NOT NULL DEFAULT 10,
  badge             VARCHAR(30),
  is_available      BOOLEAN NOT NULL DEFAULT true,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Sessions & Orders ----------
CREATE TABLE dining_sessions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id  UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  table_id       UUID NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
  is_active      BOOLEAN NOT NULL DEFAULT true,
  opened_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at      TIMESTAMPTZ
);

CREATE TABLE orders (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id     UUID NOT NULL REFERENCES dining_sessions(id) ON DELETE CASCADE,
  order_number   VARCHAR(20) UNIQUE NOT NULL,
  status         order_status NOT NULL DEFAULT 'ORDER_PLACED',
  subtotal       NUMERIC(10,2) NOT NULL,
  gst_amount     NUMERIC(10,2) NOT NULL,
  total          NUMERIC(10,2) NOT NULL,
  special_notes  TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE order_items (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id       UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  menu_item_id   UUID NOT NULL REFERENCES menu_items(id),
  quantity       INT NOT NULL CHECK (quantity > 0),
  unit_price     NUMERIC(10,2) NOT NULL,
  special_request TEXT
);

CREATE TABLE order_status_history (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id      UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status        order_status NOT NULL,
  changed_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  changed_by    UUID REFERENCES users(id) -- null when customer/system triggered
);

-- ---------- Waiter requests ----------
CREATE TABLE waiter_requests (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  table_id      UUID NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
  type          VARCHAR(30) NOT NULL DEFAULT 'ASSISTANCE', -- ASSISTANCE | PAYMENT_ASSISTANCE
  status        VARCHAR(20) NOT NULL DEFAULT 'PENDING',    -- PENDING | ACKNOWLEDGED | RESOLVED
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at   TIMESTAMPTZ
);

-- ---------- Billing & Payments ----------
CREATE TABLE bills (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id     UUID NOT NULL REFERENCES dining_sessions(id) ON DELETE CASCADE,
  bill_number    VARCHAR(20) UNIQUE NOT NULL,
  subtotal       NUMERIC(10,2) NOT NULL,
  gst_amount     NUMERIC(10,2) NOT NULL,
  total          NUMERIC(10,2) NOT NULL,
  is_final       BOOLEAN NOT NULL DEFAULT false,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE payments (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id        UUID NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  method         VARCHAR(20) NOT NULL, -- UPI | CASH | CARD
  status         payment_status NOT NULL DEFAULT 'INITIATED',
  transaction_id VARCHAR(100),
  amount         NUMERIC(10,2) NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  verified_at    TIMESTAMPTZ
  cashfree_order_id VARCHAR(100),
  cashfree_cf_order_id VARCHAR(100),
  cashfree_payment_session_id TEXT,
  cashfree_payment_id VARCHAR(100)
);

-- ---------- Expenses (Person 2 writes, feeds P&L) ----------
CREATE TABLE expenses (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id  UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  description    TEXT NOT NULL,
  category       expense_category NOT NULL,
  amount         NUMERIC(10,2) NOT NULL,
  expense_date   DATE NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Indexes worth having from day 1 ----------
CREATE INDEX idx_orders_session ON orders(session_id);
CREATE INDEX idx_order_items_order ON order_items(order_id);
CREATE INDEX idx_sessions_table_active ON dining_sessions(table_id) WHERE is_active = true;
CREATE INDEX idx_tables_qr ON tables(qr_token);
CREATE INDEX IF NOT EXISTS idx_payments_cashfree_order_id
ON payments(cashfree_order_id);

CREATE INDEX IF NOT EXISTS idx_payments_cashfree_payment_id
ON payments(cashfree_payment_id);

CREATE UNIQUE INDEX idx_payments_one_live_per_bill
ON payments(bill_id)
WHERE status IN ('INITIATED', 'PENDING', 'SUCCESSFUL');
