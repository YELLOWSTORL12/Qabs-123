#!/usr/bin/env python3
"""Synthetic SQLite schema/backup round trip; never connects to Cloudflare or customer data."""
import os, sqlite3, tempfile
from pathlib import Path

ROOT = Path(os.environ['QABS_ARCHIVE_ROOT'])
STAMP = '2026-11-07T00:00:00Z'

def seed(db, name):
    if name == 'commerce':
        db.execute('INSERT INTO qs_users(id,email,created_at) VALUES(?,?,?)', ('user-a','a@example.test',STAMP))
        db.execute("INSERT INTO qs_plans(id,title,product_limit) VALUES('basic','Basic',10)")
        db.execute("INSERT INTO qs_stores(id,owner_id,slug,name,plan_id,created_at,updated_at) VALUES('store-a','user-a','a','A','basic',?,?)",(STAMP,STAMP))
        db.execute("INSERT INTO qs_products(id,store_id,title,price_cents,created_at,updated_at) VALUES('product-a','store-a','Synthetic',100,?,?)",(STAMP,STAMP))
        return 'qs_products', 'product-a', 'title'
    db.execute("INSERT INTO users(id,email,password_hash,salt,iterations,created_at) VALUES('user-a','a@example.test','synthetic','synthetic',1,?)",(STAMP,))
    db.execute("INSERT INTO requests(id,owner_id,attempt_id,entity,state,company_name,last_actor,created_at,updated_at) VALUES('request-a','user-a','attempt-a','LLC','DE','Synthetic','user-a',?,?)",(STAMP,STAMP))
    return 'requests', 'request-a', 'company_name'

def check(name, directory):
    source = sqlite3.connect(directory / (name + '-source.sqlite'))
    source.executescript((ROOT / name / 'schema.snapshot.sql').read_text(encoding='utf-8'))
    table, expected, field = seed(source, name)
    source.commit()
    schema = source.execute("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type,name").fetchall()
    assert source.execute('PRAGMA integrity_check').fetchall() == [('ok',)]
    assert not source.execute('PRAGMA foreign_key_check').fetchall()
    backup = sqlite3.connect(directory / (name + '-backup.sqlite'))
    source.backup(backup)
    source.execute('UPDATE ' + table + ' SET ' + field + '=? WHERE id=?', ('Changed after backup', expected))
    source.commit()
    restored = sqlite3.connect(directory / (name + '-restored.sqlite'))
    backup.backup(restored)
    restored.execute('PRAGMA foreign_keys=ON')
    assert restored.execute('PRAGMA integrity_check').fetchall() == [('ok',)]
    assert not restored.execute('PRAGMA foreign_key_check').fetchall()
    assert restored.execute("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type,name").fetchall() == schema
    assert restored.execute('SELECT id,' + field + ' FROM ' + table).fetchall() == [(expected, 'Synthetic')]
    assert source.execute('SELECT id,' + field + ' FROM ' + table).fetchall() == [(expected, 'Changed after backup')]
    if name == 'commerce':
        try:
            restored.execute("INSERT INTO qs_products(id,store_id,title,price_cents,created_at,updated_at) VALUES('orphan','missing','Invalid',1,?,?)", (STAMP,STAMP))
        except sqlite3.IntegrityError:
            pass
        else:
            raise AssertionError('foreign-key enforcement did not reject orphan')
    else:
        try:
            restored.execute("INSERT INTO requests(id,owner_id,attempt_id,entity,state,company_name,last_actor,created_at,updated_at) VALUES('orphan','missing','orphan-attempt','LLC','DE','Invalid','user-a',?,?)", (STAMP, STAMP))
        except sqlite3.IntegrityError:
            pass
        else:
            raise AssertionError('foreign-key enforcement did not reject orphan')
    restored.close(); backup.close(); source.close()
    print(f'PASS: {name} synthetic SQLite backup/restore, schema, rows, integrity and foreign keys')

with tempfile.TemporaryDirectory(prefix='qabs-synthetic-restore-') as temp:
    for service in ('commerce', 'dashboard'):
        check(service, Path(temp))
print('Scope: schema snapshots and invented data only; not Cloudflare D1 or production backup/restore.')
