# API Contract — shared response shape

Every endpoint, from either person, returns one of these two shapes. Use `src/utils/apiResponse.js` — never hand-roll `res.json(...)` directly.

## Success
```json
{
  "success": true,
  "data": { },
  "message": "Order created successfully"
}
```

## Error
```json
{
  "success": false,
  "error": {
    "code": "ORDER_ITEM_UNAVAILABLE",
    "message": "One or more items are no longer available",
    "details": { "itemId": "..." }
  }
}
```

- `code` is a SCREAMING_SNAKE_CASE string, unique per failure reason — the frontend switches on this, not on `message`.
- HTTP status still matters: 400 (validation), 401/403 (auth), 404 (not found), 409 (conflict, e.g. duplicate payment), 500 (server).
- Never leak stack traces in `message` — that's what the `errorHandler` middleware strips in production.

## Auth header
```
Authorization: Bearer <jwt>
```
Required for all `/api/kitchen/*` and `/api/owner/*` routes. Customer-facing routes (`/api/menu`, `/api/orders`, `/api/session`, `/api/tables/:qrToken`) never require it.

## JWT payload shape
```json
{
  "sub": "<user id>",
  "role": "OWNER | KITCHEN",
  "restaurantId": "<restaurant id>",
  "iat": 0,
  "exp": 0
}
```

## Pagination (for list/report endpoints)
Query params: `?page=1&limit=20`
```json
{
  "success": true,
  "data": [ ],
  "pagination": { "page": 1, "limit": 20, "total": 134, "totalPages": 7 }
}
```
