// Canonical Socket.IO event names + room keys. Future controllers/services
// import these (never inline strings) so customer/kitchen/owner stay in sync.
//
// Room architecture:
//   kitchen          — all KITCHEN staff (order feed, waiter requests)
//   owner            — OWNER staff (dashboard updates; owners also join kitchen)
//   table:<tableId>  — anyone viewing a specific table (customer kiosk joins
//                      the table it sits at; refined with session scoping later)
//   session:<token>  — a single dining session (running bill, payment status)

const SOCKET_EVENTS = {
  NEW_ORDER: 'order:new',
  ORDER_STATUS_CHANGED: 'order:status-changed',
  WAITER_REQUEST_CREATED: 'waiter:request-created',
  WAITER_REQUEST_UPDATED: 'waiter:request-updated',
  TABLE_STATUS_CHANGED: 'table:status-changed',
  MENU_AVAILABILITY_CHANGED: 'menu:availability-changed',
  MENU_UPDATED: 'menu:updated',
  EXPENSE_CREATED: 'expense:created',
  EXPENSE_UPDATED: 'expense:updated',
  EXPENSE_DELETED: 'expense:deleted',
  PAYMENT_ASSISTANCE_REQUESTED: 'payment:assistance-requested',
  PAYMENT_STATUS_CHANGED: 'payment:status-changed',
  OWNER_DASHBOARD_UPDATED: 'owner:dashboard-updated',
  BILL_FINALIZED: 'bill:finalized',
  PAYMENT_INITIATED: 'payment:initiated',
  PAYMENT_VERIFIED: 'payment:verified',
  QR_REGENERATED: 'qr:regenerated',
};

const ROOM = {
  kitchen: () => 'kitchen',
  owner: () => 'owner',
  table: (tableId) => `table:${tableId}`,
  session: (sessionToken) => `session:${sessionToken}`,
};

module.exports = { SOCKET_EVENTS, ROOM };
