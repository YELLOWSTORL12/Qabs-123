-- Make the customer revision used by optimistic concurrency explicit for databases
-- that already applied 0006 before the customer API change.
ALTER TABLE store_customers ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
