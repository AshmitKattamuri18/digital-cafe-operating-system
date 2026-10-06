-- AlterEnum
ALTER TYPE "OrderStatus" ADD VALUE 'CANCELLED';

-- DropIndex
DROP INDEX "Bill_diningSessionId_idx";
