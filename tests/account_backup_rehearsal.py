"""Synthetic SQLite-only restore rehearsal. Never point this at real databases."""
import sqlite3
import tempfile
import unittest
from pathlib import Path


class SyntheticBackupRestoreTest(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory(prefix="qabs-synthetic-")
        self.root = Path(self.folder.name)
        self.source = sqlite3.connect(self.root / "synthetic-source.sqlite")
        self.source.execute("PRAGMA foreign_keys=ON")
        self.source.executescript('''
            CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE);
            CREATE TABLE stores (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id));
            INSERT INTO users VALUES ('fixture-user-1', 'alpha@example.test');
            INSERT INTO users VALUES ('fixture-user-2', 'beta@example.test');
            INSERT INTO stores VALUES ('fixture-store-1', 'fixture-user-1');
        ''')
        self.source.commit()

    def tearDown(self):
        self.source.close()
        self.folder.cleanup()

    def state(self, db):
        return (db.execute('SELECT id,email FROM users ORDER BY id').fetchall(),
                db.execute('SELECT id,owner_id FROM stores ORDER BY id').fetchall())

    def test_backup_restore_preserves_fixture_relationships_and_source(self):
        expected = self.state(self.source)
        backup = sqlite3.connect(self.root / 'synthetic-backup.sqlite')
        self.source.backup(backup)
        backup.close()
        target = sqlite3.connect(self.root / 'synthetic-target.sqlite')
        backup = sqlite3.connect(self.root / 'synthetic-backup.sqlite')
        backup.backup(target)
        target.execute('PRAGMA foreign_keys=ON')
        target.execute("INSERT INTO users VALUES ('fixture-user-3','gamma@example.test')")
        target.commit()
        self.assertNotEqual(self.state(target), expected)
        # Restore into the isolated target; source remains untouched.
        backup.backup(target)
        target.execute('PRAGMA foreign_keys=ON')
        self.assertEqual(self.state(target), expected)
        self.assertEqual(self.state(self.source), expected)
        self.assertEqual(target.execute('PRAGMA integrity_check').fetchone()[0], 'ok')
        self.assertEqual(target.execute('PRAGMA foreign_key_check').fetchall(), [])
        target.close()
        backup.close()

    def test_unique_conflict_rolls_back_complete_transaction(self):
        before = self.state(self.source)
        with self.assertRaises(sqlite3.IntegrityError):
            with self.source:
                self.source.execute("INSERT INTO users VALUES ('fixture-user-4','delta@example.test')")
                self.source.execute("INSERT INTO users VALUES ('fixture-user-5','alpha@example.test')")
        self.assertEqual(self.state(self.source), before)


if __name__ == '__main__':
    unittest.main()
