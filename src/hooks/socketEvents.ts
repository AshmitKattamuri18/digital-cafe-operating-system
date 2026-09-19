// Socket.IO event names — sourced from backend src/sockets/events.js.
// Do not invent event names; these must match the server exactly.

export const SOCKET_EVENTS = {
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
} as const;

export const ROOM_JOIN = 'room:join';
export const ROOM_JOIN_ACK = 'room:join-ack';
export const ROOM_JOIN_NACK = 'room:join-nack';
export const ROOM_LEAVE = 'room:leave';
export const AUTH_ERROR = 'auth:error';

export type SocketEvent = (typeof SOCKET_EVENTS)[keyof typeof SOCKET_EVENTS];
