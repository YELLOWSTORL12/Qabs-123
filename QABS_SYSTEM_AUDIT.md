# QABS system audit — 2026-12-02

Status: partial point-in-time audit; not a release certification.

- Canonical repository: `YELLOWSTORL12/Qabs-123`; baseline main `a19abeec2d16d38e52295600cfa388eabb16a8d7`.
- PR #179 merged; #180 and #181 closed unmerged and described as superseded by draft #182. PR #201 remained draft with a failed validate job at head b945cb2. PR #203 is a separate draft containing inventory changes and has a successful validate job; no merge performed in this audit.
- Seven Pages projects observed; three Git-connected projects have custom preview branch allowlists. Do not interpret idle queued entries as success: the 0396c9e login branch was skipped with `branch_config` until explicitly allowed.
- 2026-12-02 preview build `0c2fae4f-eb75-4334-9e66-5b57b3afa042`, commit `0396c9eb426e9f9cc9ef4f561e0028e002c9c3d9`, completed; /login and /workspace/login returned 404. /studio/login returned HTML 200, which is not proof of working authentication.
- The Pages STUDIO_API binding points to `qabs-digital-portal-staging`, but its live health reports `production-limited`, `productionReady:false`; preview /health returns 503. The Worker received a rollback at 16:13 UTC. Do not infer isolation or reverse that rollback from its name.
- This audit did not examine all branches, historical source, customer workflows, D1 rows, R2 objects, billing, Shopify or full security. Further investigation is required.
