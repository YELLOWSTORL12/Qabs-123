# Archived commerce prefix adapter snapshot

Source repository: YELLOWSTORL12/QABS-UNIFIED
Source branch: agent/commerce-script-bounded-read-20261110

Eight unique files are archived here. Every destination blob SHA was checked against its source blob SHA. These files implement a local /recovered-commerce path adapter and static-asset rewrites. Source comments state this is not a complete deployment wrapper; navigation, cookies, authentication, provider flows, and hosted isolation require separate review. The optional integration test uses synthetic in-memory SQLite and is not Cloudflare D1 evidence. The manual browser probe requires Playwright and a separately reviewed local Worker; it is an intercepted local-only probe, not production evidence.

No archive restore script was executed, no tests were run during this transfer, no Worker or binding was changed, and no deployment occurred. Common credential patterns were scanned in the eight files and none were flagged.
