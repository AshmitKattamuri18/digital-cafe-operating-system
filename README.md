# Brew & Bean — Digital Café Operating System (Phase 1)

Single-café frontend foundation: customer menu site, kitchen dashboard and
owner console. React + Vite + TypeScript + Tailwind CSS v4 + React Router.

> Phase 1 scope only: layouts, design system, reusable UI kit, routes,
> TypeScript domain types and mock data. No backend, auth logic, payments,
> analytics or realtime — those land in later phases.

## Project structure

```
src/
  components/ui/        reusable kit (Button, Card, Badge, Input, …)
  components/           shared PlaceholderPage shell
  pages/customer|kitchen|owner/
  layouts/              CustomerLayout, KitchenLayout, OwnerLayout
  routes/               React Router definitions
  hooks/                useTableSession (Phase 2 state seam)
  services/             mockStore (stable read API over mock data)
  types/                Restaurant, Table, MenuItem, Order, Bill, …
  data/                 restaurant, tables, menu, orders, expenses
  lib/                  cn(), formatINR()
```

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build
npm run lint
```

## Routes

| Area     | Routes |
| -------- | ------ |
| Customer | `/customer/menu` `/customer/cart` `/customer/orders` `/customer/bill` |
| Kitchen  | `/kitchen/login` `/kitchen/dashboard` `/kitchen/orders` `/kitchen/tables` `/kitchen/requests` |
| Owner    | `/owner/login` `/owner/dashboard` `/owner/menu` `/owner/orders` `/owner/tables` `/owner/expenses` `/owner/qr` `/owner/reports` |

`/` is a landing page linking the three areas (dev convenience only).
