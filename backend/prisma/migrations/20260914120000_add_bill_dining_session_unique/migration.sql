-- Add unique constraint on Bill.diningSessionId to enforce one bill per dining session
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_diningSessionId_key" UNIQUE ("diningSessionId");
