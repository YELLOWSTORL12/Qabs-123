import pathlib, sqlite3, unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]

class OrderCustomerTenantGuard(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        for path in sorted((ROOT / 'migrations').glob('*.sql')):
            self.db.executescript(path.read_text())
        self.db.execute("INSERT INTO users(id,email,password_hash,display_name) VALUES ('u1','a@example.test','x','A'),('u2','b@example.test','x','B')")
        self.db.execute("INSERT INTO stores(id,owner_user_id,name,slug) VALUES ('s1','u1','A','a'),('s2','u2','B','b')")
        self.db.execute("INSERT INTO store_customers(id,store_id,name,email) VALUES ('c1','s1','A','a@example.test'),('c2','s2','B','b@example.test')")

    def tearDown(self): self.db.close()

    def insert(self, id, store, customer):
        self.db.execute("INSERT INTO store_orders(id,store_id,customer_id,order_number,customer_name,customer_email,total_minor) VALUES (?,?,?,?,?,?,?)", (id,store,customer,id,'Test','test@example.test',100))

    def test_valid_same_store_and_guest(self):
        self.insert('o1','s1','c1'); self.insert('guest','s1',None)
        self.assertEqual(self.db.execute('PRAGMA foreign_key_check').fetchall(), [])

    def test_cross_store_insert_is_rejected(self):
        with self.assertRaisesRegex(sqlite3.IntegrityError, 'order_customer_store_mismatch'): self.insert('o1','s1','c2')

    def test_cross_store_order_updates_are_rejected(self):
        self.insert('o1','s1','c1')
        with self.assertRaisesRegex(sqlite3.IntegrityError, 'order_customer_store_mismatch'): self.db.execute("UPDATE store_orders SET customer_id='c2' WHERE id='o1'")
        with self.assertRaisesRegex(sqlite3.IntegrityError, 'order_customer_store_mismatch'): self.db.execute("UPDATE store_orders SET store_id='s2' WHERE id='o1'")

    def test_parent_move_with_existing_order_is_rejected(self):
        self.insert('o1','s1','c1')
        with self.assertRaisesRegex(sqlite3.IntegrityError, 'customer_store_move_has_orders'): self.db.execute("UPDATE store_customers SET store_id='s2' WHERE id='c1'")

    def test_deleting_customer_keeps_order_and_clears_reference(self):
        self.insert('o1','s1','c1'); self.db.execute("DELETE FROM store_customers WHERE id='c1'")
        self.assertEqual(self.db.execute("SELECT customer_id FROM store_orders WHERE id='o1'").fetchone(), (None,))

    def test_replay_guard_is_idempotent(self):
        sql=(ROOT/'migrations'/'0011_store_order_customer_tenant_guard.sql').read_text(); self.db.executescript(sql)
        with self.assertRaisesRegex(sqlite3.IntegrityError, 'order_customer_store_mismatch'): self.insert('o1','s1','c2')

if __name__ == '__main__': unittest.main()
