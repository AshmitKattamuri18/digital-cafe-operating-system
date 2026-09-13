// Prisma client singleton.
// Import this (const prisma = require('./config/db')) in services later.
// globalThis guard keeps nodemon restarts / hot reload from opening many pools.

const { PrismaClient } = require('@prisma/client');

const globalForPrisma = globalThis;

const prisma = globalForPrisma.__cafeOsPrisma || new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__cafeOsPrisma = prisma;
}

module.exports = prisma;
