# QABS test report — 2026-12-02

| Check | Observed result | Scope / evidence |
|---|---|---|
| Inventory PR #201 | validate failed | GitHub Actions job 143722160877 at b945cb2; do not merge. |
| Inventory fix PR #203 | validate passed | Job 143727991983 at 83992f3; two locally isolated SQLite-backed tests passed on Node 24. No live D1/concurrency or browser acceptance proof. |
| Login alias PR #205 | validate passed | Job 143733757119 at ea2e7ae; two local mocked-binding tests passed on Node 24. No real sign-in verified. |
| Preview build 0396c9e | Build/deploy successful | Pages deployment 0c2fae4f-eb75-4334-9e66-5b57b3afa042; /login and /workspace/login HTTP 404; /studio/login HTTP 200 HTML. |
| Preview health | Failed readiness | /health 503; bound Worker /studio/health reports production-limited and productionReady false. |
| Guest access | Limited checks | Preview /studio/api/me returned 401; staging /api/auth/me returned user:null. These do not prove full authorization. |

No authenticated end-to-end, full tenant isolation, live email delivery, payment, Shopify or independent security audit completed here.
