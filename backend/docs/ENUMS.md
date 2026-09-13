# Shared Enums — agree on these BEFORE writing any code

Both of you import these from the same file (`src/utils/enums.js`), never redefine them locally.

## OrderStatus
```
ORDER_PLACED       -- customer submits order (Person 1)
KITCHEN_RECEIVED    -- kitchen dashboard acknowledges (Person 2)
PREPARING            -- chef starts (Person 2)
READY                -- food ready (Person 2)
SERVED               -- delivered to table (Person 2)
CANCELLED            -- order cancelled (either side, before KITCHEN_RECEIVED)
```

## TableStatus
```
AVAILABLE
OCCUPIED
ORDERING
PREPARING
READY
PAYMENT_PENDING
PAID
```

## PaymentStatus
```
INITIATED
PENDING
SUCCESSFUL
FAILED
CANCELLED
```

## Roles (auth)
```
OWNER
KITCHEN
```
Customers never authenticate — their identity is the `dining_session` tied to their table/QR token.

## Expense categories
```
INGREDIENTS
ELECTRICITY
GAS
STAFF_SALARY
RENT
PACKAGING
MAINTENANCE
OTHER
```
