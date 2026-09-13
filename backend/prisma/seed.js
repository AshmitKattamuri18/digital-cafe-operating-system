// Prisma seed — Step 2 baseline data. Re-runnable (upserts + skipDuplicates).
// Run: npm run db:seed
// Dev credentials are documented in README.md only — never printed here.

const { randomUUID } = require('node:crypto');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const CATEGORIES = [
  { name: 'Pizza', description: 'Wood-fired pizzas', displayOrder: 1 },
  { name: 'Pasta', description: 'Italian pastas', displayOrder: 2 },
  { name: 'Burgers', description: 'Crispy burgers', displayOrder: 3 },
  { name: 'Sandwiches', description: 'Grilled sandwiches', displayOrder: 4 },
  { name: 'Coffee', description: 'Hot and cold brews', displayOrder: 5 },
  { name: 'Shakes', description: 'Thick milkshakes', displayOrder: 6 },
  { name: 'Starters', description: 'Quick bites', displayOrder: 7 },
  { name: 'Desserts', description: 'Sweet endings', displayOrder: 8 },
];

// [category, name, description, isVeg, sellingPrice, foodCost, prepMin, badge?]
const MENU_ITEMS = [
  ['Pizza', 'Margherita Blast', 'Classic cheese burst with basil', true, 249, 85, 15, 'Bestseller'],
  ['Pizza', 'Farmhouse Veggie', 'Loaded garden veggies, extra mozzarella', true, 299, 105, 18, null],
  ['Pizza', 'Chicken Tikka Pizza', 'Smoky chicken tikka, mint drizzle', false, 349, 130, 20, null],
  ['Pasta', 'Alfredo White Sauce', 'Creamy parmesan white sauce penne', true, 279, 95, 15, null],
  ['Pasta', 'Arrabbiata Red Sauce', 'Tangy tomato-basil spicy penne', true, 259, 85, 15, null],
  ['Pasta', 'Chicken Pesto Pasta', 'Basil pesto, grilled chicken strips', false, 329, 125, 18, null],
  ['Burgers', 'Classic Veg Crunch', 'Crispy veg patty, house sauce', true, 149, 50, 10, 'Value Pick'],
  ['Burgers', 'Paneer Crispy Burger', 'Spiced paneer patty, chipotle mayo', true, 199, 70, 12, null],
  ['Burgers', 'Chicken Zinger', 'Crunchy fried chicken fillet', false, 229, 85, 12, null],
  ['Sandwiches', 'Veg Grilled Sandwich', 'Triple-layer mint grilled sandwich', true, 129, 40, 8, null],
  ['Sandwiches', 'Corn Mayo Sandwich', 'Creamy corn-mayo filling, toasted', true, 149, 48, 8, null],
  ['Sandwiches', 'Chicken Club Sandwich', 'Grilled chicken, egg, coleslaw', false, 199, 75, 10, null],
  ['Coffee', 'Espresso Shot', 'Strong single-origin shot', true, 99, 25, 5, null],
  ['Coffee', 'Cappuccino', 'Classic frothy cappuccino', true, 149, 40, 5, 'Bestseller'],
  ['Coffee', 'Vietnamese Cold Brew', 'Slow-steeped, served over ice', true, 179, 45, 6, null],
  ['Shakes', 'Oreo Crunch Shake', 'Cookies-and-cream thickshake', true, 199, 60, 7, 'Kids Love It'],
  ['Shakes', 'Mango Seasonal Shake', 'Alphonso pulp, fresh cream', true, 219, 65, 7, null],
  ['Shakes', 'KitKat Shake', 'Chocolate wafer blend, whipped top', true, 229, 70, 7, null],
  ['Starters', 'Peri Peri French Fries', 'Crispy fries, peri peri dust', true, 129, 35, 8, null],
  ['Starters', 'Cheesy Garlic Bread', 'Garlic butter, molten cheese', true, 159, 45, 10, null],
  ['Starters', 'Chicken Nuggets (8 pc)', 'Golden fried, honey mustard dip', false, 199, 75, 10, null],
  ['Desserts', 'Sizzling Brownie', 'Hot brownie, vanilla scoop, chocolate sauce', true, 199, 65, 12, null],
  ['Desserts', 'Tiramisu Cup', 'Espresso-soaked classic Italian dessert', true, 229, 80, 5, null],
  ['Desserts', 'Gulab Jamun Cheesecake', 'Fusion cheesecake with jamun compote', true, 249, 85, 5, "Chef's Special"],
];

async function main() {
  // 1. Single restaurant
  let restaurant = await prisma.restaurant.findFirst();
  if (!restaurant) {
    restaurant = await prisma.restaurant.create({
      data: { name: 'Digital Café', address: 'Shop 12, MG Road, Bengaluru, Karnataka 560001' },
    });
  }

  // 2. Exactly 20 tables, each with a unique QR token
  await prisma.table.createMany({
    data: Array.from({ length: 20 }, (_, i) => ({
      restaurantId: restaurant.id,
      tableNumber: i + 1,
      qrToken: randomUUID(),
      status: 'AVAILABLE',
    })),
    skipDuplicates: true,
  });

  // 3. Categories (upsert by restaurant + name)
  for (const c of CATEGORIES) {
    await prisma.menuCategory.upsert({
      where: { restaurantId_name: { restaurantId: restaurant.id, name: c.name } },
      update: { description: c.description, displayOrder: c.displayOrder },
      create: { restaurantId: restaurant.id, ...c },
    });
  }
  const categories = await prisma.menuCategory.findMany({ where: { restaurantId: restaurant.id } });
  const categoryIdByName = Object.fromEntries(categories.map((c) => [c.name, c.id]));

  // 4. Menu items (upsert by category + name)
  for (const [cat, name, description, isVeg, sellingPrice, foodCost, preparationTime, badge] of MENU_ITEMS) {
    const categoryId = categoryIdByName[cat];
    await prisma.menuItem.upsert({
      where: { categoryId_name: { categoryId, name } },
      update: { description, isVeg, sellingPrice, foodCost, preparationTime, badge, isAvailable: true },
      create: {
        restaurantId: restaurant.id,
        categoryId,
        name,
        description,
        isVeg,
        sellingPrice,
        foodCost,
        preparationTime,
        badge,
        isAvailable: true,
      },
    });
  }

  // 5. Dev staff users (bcrypt-hashed; credentials live in README only)
  const staff = [
    { name: 'Cafe Owner', email: 'owner@digitalcafe.local', password: 'Owner@123', role: 'OWNER' },
    { name: 'Head Chef', email: 'kitchen@digitalcafe.local', password: 'Kitchen@123', role: 'KITCHEN' },
  ];
  for (const s of staff) {
    await prisma.user.upsert({
      where: { email: s.email },
      update: {},
      create: {
        restaurantId: restaurant.id,
        name: s.name,
        email: s.email,
        passwordHash: await bcrypt.hash(s.password, 10),
        role: s.role,
        isActive: true,
      },
    });
  }

  const counts = {
    restaurants: await prisma.restaurant.count(),
    tables: await prisma.table.count({ where: { restaurantId: restaurant.id } }),
    categories: categories.length,
    menuItems: await prisma.menuItem.count({ where: { restaurantId: restaurant.id } }),
    users: await prisma.user.count({ where: { restaurantId: restaurant.id } }),
  };
  console.log('[seed] done:', JSON.stringify(counts));
}

main()
  .catch((e) => {
    console.error('[seed] failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
