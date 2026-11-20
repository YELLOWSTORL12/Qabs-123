# Synthetic account backup and restore rehearsal

On 2026-11-20 two offline Python SQLite tests passed using fabricated users and store ownership records. They exercised SQLite backup to a temporary file, restoration into an isolated local target, integrity and foreign-key checks, preservation of the synthetic source, and rollback after a duplicate-email conflict. Run locally using `python3 -m unittest discover -s tests -p 'account_backup_rehearsal.py' -v`. The existing Node CI does not automatically execute this Python file.

This is not a Cloudflare D1 restore, not a backup of real customer data, and not proof that D1 export/import or a production recovery will work. No customer data, password hashes, tokens, or cloud resources were accessed by these tests.

Cloudflare documents that D1 Time Travel restore overwrites the selected database in place and does not currently clone it into another database: https://developers.cloudflare.com/d1/reference/time-travel/ . Do not run it on any live database for this rehearsal. The existing synthetic-named Cloudflare database contains tables, so its name alone does not authorize overwriting it.

The account billing subscription endpoint returned 403 for the current OAuth connection. The account has 15 D1 databases, while Cloudflare documents 10 as the free-plan limit: https://developers.cloudflare.com/d1/platform/limits/ . Account plan, remaining quota and cost of a new database were not verified; no new resource was created. Determine the plan and usable quota before creating an isolated D1 resource. A separate, protected live-data backup, verified restore, and identity/ownership mapping remain required.
