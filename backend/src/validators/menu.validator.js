// Owner menu management request schemas (Zod).
// All mutations are OWNER-only. restaurantId never accepted from client.

const { z } = require('zod');

const UUID = () => z.string().uuid('Invalid ID format');

// ---- category bodies -------------------------------------------------------

const categoryCreateSchema = z
  .object({
    name: z.string().min(1, 'Name is required').max(100, 'Name too long'),
    description: z.string().max(500, 'Description too long').optional(),
    displayOrder: z.number().int().optional(),
  })
  .strict();

const categoryUpdateSchema = z
  .object({
    name: z.string().min(1).max(100).optional(),
    description: z.string().max(500).nullable().optional(),
    displayOrder: z.number().int().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

const categoryIdParam = z.object({ id: UUID() });

// ---- item bodies -----------------------------------------------------------

const itemCreateSchema = z
  .object({
    categoryId: UUID(),
    name: z.string().min(1, 'Name is required').max(100, 'Name too long'),
    description: z.string().max(500, 'Description too long').optional(),
    image: z.string().url('Invalid image URL').max(500).nullable().optional(),
    isVeg: z.boolean('isVeg must be a boolean'),
    sellingPrice: z.number().positive('Price must be positive').max(100000, 'Price too high'),
    foodCost: z.number().nonnegative().max(100000).optional(),
    preparationTime: z.number().int().min(1).max(240),
    isAvailable: z.boolean().optional(),
    badge: z.string().max(30).nullable().optional(),
  })
  .strict();

const itemUpdateSchema = z
  .object({
    categoryId: UUID().optional(),
    name: z.string().min(1).max(100).optional(),
    description: z.string().max(500).nullable().optional(),
    image: z.string().url().max(500).nullable().optional(),
    isVeg: z.boolean().optional(),
    sellingPrice: z.number().positive().max(100000).optional(),
    foodCost: z.number().nonnegative().max(100000).nullable().optional(),
    preparationTime: z.number().int().min(1).max(240).optional(),
    isAvailable: z.boolean().optional(),
    badge: z.string().max(30).nullable().optional(),
  })
  .strict();

const itemIdParam = z.object({ id: UUID() });

// ---- query -----------------------------------------------------------------

const itemsQuerySchema = z
  .object({
    categoryId: UUID().optional(),
    isAvailable: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  })
  .strict();

module.exports = {
  categoryCreateSchema,
  categoryUpdateSchema,
  categoryIdParam,
  itemCreateSchema,
  itemUpdateSchema,
  itemIdParam,
  itemsQuerySchema,
};
