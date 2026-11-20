#!/usr/bin/env python3
"""Synthetic-only SQL tenant-boundary regression checks for the QABS Commerce schema."""
from pathlib import Path
import json
import sqlite3

ROOT = Path(__file__).resolve().parents[1]
SCHEMA = ROOT / "commerce" / "schema.snapshot.sql"


def main():
    db = sqlite3.connect(":memory:")
    db.row_factory = sqlite3.Row
    db.executescript(SCHEMA.read_text(encoding="utf-8"))

    stamp = "2026-11-07T00:00:00Z"
    for uid, email in (("u-a", "a@example.test"), ("u-b", "b@example.test")):
        db.execute(
            "INSERT INTO qs_users(id,email,created_at) VALUES(?,?,?)",
            (uid, email, stamp),
        )
    db.execute(
        "INSERT INTO qs_plans(id,title,product_limit,price_cents,cycle,status) "
        "VALUES('basic','Basic',25,1900,'month','approved')"
    )
    for sid, owner, slug in (
        ("s-a", "u-a", "tenant-a"),
        ("s-b", "u-b", "tenant-b"),
    ):
        db.execute(
            "INSERT INTO qs_stores(id,owner_id,slug,name,plan_id,created_at,updated_at) "
            "VALUES(?,?,?,?,?,?,?)",
            (sid, owner, slug, slug, "basic", stamp, stamp),
        )
    for pid, sid, title in (
        ("p-a", "s-a", "A product"),
        ("p-b", "s-b", "B product"),
    ):
        db.execute(
            "INSERT INTO qs_products(id,store_id,title,price_cents,stock,status,created_at,updated_at) "
            "VALUES(?,?,?,?,?,'published',?,?)",
            (pid, sid, title, 500, 10, stamp, stamp),
        )

    checks = []
    checks.append(
        db.execute(
            "SELECT s.id FROM qs_stores s JOIN qs_plans p ON p.id=s.plan_id "
            "WHERE s.id=? AND s.owner_id=?",
            ("s-b", "u-a"),
        ).fetchone() is None
    )
    checks.append(
        db.execute(
            "SELECT s.id FROM qs_stores s WHERE s.id=? AND s.owner_id=?",
            ("s-b", "u-b"),
        ).fetchone() is not None
    )
    checks.append(
        [r["id"] for r in db.execute(
            "SELECT id FROM qs_products WHERE store_id=?", ("s-a",)
        )] == ["p-a"]
    )
    checks.append(
        db.execute(
            "SELECT id FROM qs_products WHERE id=? AND store_id=?",
            ("p-b", "s-a"),
        ).fetchone() is None
    )

    db.execute(
        "INSERT INTO qs_buyer_order_drafts(id,buyer_id,store_id,attempt_id,request_hash,"
        "quote_fingerprint,snapshot_json,subtotal_cents,currency,state,created_at,expires_at) "
        "VALUES(?,?,?,?,?,?,?,?,?,'draft',?,?)",
        (
            "d-b", "u-b", "s-b", "attempt-b", "a" * 64, "b" * 64,
            json.dumps({"lines": [], "store_name": "tenant-b"}), 500,
            "USD", stamp, 2_000_000_000,
        ),
    )
    checks.append(
        db.execute(
            "SELECT id FROM qs_buyer_order_drafts WHERE id=? AND buyer_id=?",
            ("d-b", "u-a"),
        ).fetchone() is None
    )
    checks.append(
        db.execute(
            "SELECT id FROM qs_buyer_order_drafts WHERE buyer_id=?", ("u-a",)
        ).fetchall() == []
    )
    checks.append(
        db.execute(
            "SELECT id FROM qs_buyer_order_drafts WHERE id=? AND buyer_id=?",
            ("d-b", "u-b"),
        ).fetchone() is not None
    )

    db.execute(
        "INSERT INTO qs_service_requests(id,owner_id,portal_slug,selection_json,attempt_id,created_at,updated_at) "
        "VALUES(?,?,?,?,?,?,?)",
        ("r-b", "u-b", "formation", "{}", "attempt-r", stamp, stamp),
    )
    checks.append(
        db.execute(
            "SELECT id,owner_id FROM qs_service_requests WHERE id=? AND owner_id=?",
            ("r-b", "u-a"),
        ).fetchone() is None
    )

    try:
        db.execute(
            "INSERT INTO qs_products(id,store_id,title,price_cents,stock,status,created_at,updated_at) "
            "VALUES('orphan-product','missing-store','invalid',1,0,'draft',?,?)",
            (stamp, stamp),
        )
        checks.append(False)
    except sqlite3.IntegrityError:
        checks.append(True)

    assert all(checks), "A cross-tenant or foreign-key assertion failed"
    print(f"PASS: {len(checks)}/{len(checks)} synthetic tenant-boundary SQL assertions")
    print("Scope: store ownership, product listing/detail, buyer draft read/list, service request ownership, FK enforcement")
    print("Not covered: HTTP/session/CSRF, Worker routing, or live Worker E2E")


if __name__ == "__main__":
    main()
