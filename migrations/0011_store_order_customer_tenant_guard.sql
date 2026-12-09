-- Isolated preview candidate. Run the mismatch preflight below against the
-- target database before application. Stop if it returns any rows; investigate
-- and reconcile without deleting data. Existing invalid rows are not repaired.
-- SELECT o.id FROM store_orders o JOIN store_customers c ON c.id=o.customer_id
-- WHERE o.store_id <> c.store_id;
-- This is defense in depth, not a replacement for API authorization.
CREATE TRIGGER IF NOT EXISTS guard_order_customer_store_insert
BEFORE INSERT ON store_orders
WHEN NEW.customer_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM store_customers WHERE id=NEW.customer_id AND store_id=NEW.store_id
)
BEGIN SELECT RAISE(ABORT, 'order_customer_store_mismatch'); END;

CREATE TRIGGER IF NOT EXISTS guard_order_customer_store_update
BEFORE UPDATE OF store_id, customer_id ON store_orders
WHEN NEW.customer_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM store_customers WHERE id=NEW.customer_id AND store_id=NEW.store_id
)
BEGIN SELECT RAISE(ABORT, 'order_customer_store_mismatch'); END;

CREATE TRIGGER IF NOT EXISTS guard_customer_store_move
BEFORE UPDATE OF store_id ON store_customers
WHEN NEW.store_id <> OLD.store_id AND EXISTS (
  SELECT 1 FROM store_orders WHERE customer_id=OLD.id AND store_id<>NEW.store_id
)
BEGIN SELECT RAISE(ABORT, 'customer_store_move_has_orders'); END;
