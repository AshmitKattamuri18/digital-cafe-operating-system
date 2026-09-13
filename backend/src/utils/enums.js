// Single source of truth for enums — matches docs/ENUMS.md and DB_SCHEMA.sql
// Do NOT redefine these anywhere else.

const OrderStatus = Object.freeze({
  ORDER_PLACED: 'ORDER_PLACED',
  KITCHEN_RECEIVED: 'KITCHEN_RECEIVED',
  PREPARING: 'PREPARING',
  READY: 'READY',
  SERVED: 'SERVED',
  CANCELLED: 'CANCELLED',
});

const TableStatus = Object.freeze({
  AVAILABLE: 'AVAILABLE',
  OCCUPIED: 'OCCUPIED',
  ORDERING: 'ORDERING',
  PREPARING: 'PREPARING',
  READY: 'READY',
  PAYMENT_PENDING: 'PAYMENT_PENDING',
  PAID: 'PAID',
});

const PaymentStatus = Object.freeze({
  INITIATED: 'INITIATED',
  PENDING: 'PENDING',
  SUCCESSFUL: 'SUCCESSFUL',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
});

const UserRole = Object.freeze({
  OWNER: 'OWNER',
  KITCHEN: 'KITCHEN',
});

const ExpenseCategory = Object.freeze({
  INGREDIENTS: 'INGREDIENTS',
  ELECTRICITY: 'ELECTRICITY',
  GAS: 'GAS',
  STAFF_SALARY: 'STAFF_SALARY',
  RENT: 'RENT',
  PACKAGING: 'PACKAGING',
  MAINTENANCE: 'MAINTENANCE',
  OTHER: 'OTHER',
});

module.exports = { OrderStatus, TableStatus, PaymentStatus, UserRole, ExpenseCategory };
