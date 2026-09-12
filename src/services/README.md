# Service layer → backend endpoint map

All runtime data access flows through `src/services/*` and `src/store/*`.
Nothing in `src/pages` or `src/components` touches storage directly.
Each mock below lists the REST endpoint(s) that will replace it — same
function signatures, same return shapes, no UI changes required.

| Mock module                                                            | Owns                                                          | Future endpoints                                                                                                                        |
| ---------------------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `services/menuRegistry.ts` + `store/menu.tsx`                          | Live items, categories, availability, archive                 | `GET /menu` · `POST /menu/items` · `PATCH /menu/items/:id` · `PATCH /menu/categories/:id`                                               |
| `store/cart.tsx` (+ `lib/cart.ts`, `lib/checkout.ts`, `lib/orders.ts`) | Cart, order placement, final bill, payment state machine      | `POST /orders` · `GET /orders/:id` · `GET /bills/:id` · `POST /payments` · `GET /payments/:id`                                          |
| `services/mockKitchenService.ts` + `store/kitchen.tsx`                 | Kitchen queue, status transitions, timers, staff requests     | `GET /kitchen/tickets` · `PATCH /orders/:id/status` · `GET /requests` · `PATCH /requests/:id`                                           |
| `services/mockTableService.ts`                                         | Tables, dining sessions, rollups                              | `GET /tables` · `GET /sessions/:id` · `POST /sessions` · `PATCH /sessions/:id`                                                          |
| `services/mockStore.ts`                                                | Read-only façade over static seeds                            | Replaced by the endpoints above                                                                                                         |
| `services/mockAnalyticsService.ts`                                     | Revenue/order/category/peak/table analytics (paid lines only) | `GET /analytics/kpis` · `GET /analytics/trend` · `GET /analytics/categories` · `GET /analytics/items` · `GET /analytics/tables`         |
| `services/mockReportsService.ts`                                       | Report projections + frontend CSV export                      | Same `/analytics/*` reads; CSV stays client-side                                                                                        |
| `store/expenses.tsx`                                                   | Owner expense ledger                                          | `GET /expenses` · `POST /expenses` · `PATCH /expenses/:id` · `DELETE /expenses/:id`                                                     |
| `OwnerQrPage` (QRCodeSVG over `/customer/menu?table=N`)                | Demo QR rendering                                             | `GET /tables/:n/qr` (signed payload); **server must validate table, session and order permission — the query param is never authority** |
| `store/owner.tsx`, `store/kitchen.tsx` login                           | Mock staff sessions (sessionStorage)                          | Real auth server (session/JWT); guards in `KitchenLayout`/`OwnerLayout` already redirect to login                                       |

## Non-negotiable server validations (frontend never authoritative)

- Prices, GST, bill totals — recompute server-side from the menu.
- Payment success — gateway/webhook verification only; the `CheckoutPayment`
  state machine (`INITIATED → PENDING → SUCCESSFUL | FAILED | CANCELLED`) is
  already shaped for async confirmation.
- Table identity/ownership — validate `table` context per request.
- Failed/cancelled payments never mark bills paid, never complete sessions,
  never release tables (mirrored in `store/cart.tsx` transitions).

## Conventions the backend must preserve

- Realized revenue = paid/settled bills only (`GST_RATE` in `lib/cart.ts`).
- Currency: `formatINR` (`lib/utils.ts`); dates: `formatDate`/`formatTime`/`formatDay`.
- Order stages only move forward (`store/kitchen.tsx` guard).
- Historical orders keep snapshots (archived menu items stay resolvable).
