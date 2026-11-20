# QABS Application Architecture Baseline

Date: 2026-11-20
Branch: `chore/project-structure-and-worker-inventory-20261120`
Scope: read-only inspection of the repository root and current application entrypoints.

## Confirmed root application

| Area | Current implementation | Assessment |
|---|---|---|
| Package | `package.json`, package name `react-example` | Rename only after confirming tooling and downstream references |
| UI runtime | React 19 + Vite 8 + TypeScript | Current canonical browser application |
| Entry | `index.html` → `src/main.tsx` → `src/App.tsx` | Single React root |
| Global state | `src/context/AppContext.tsx` | Imports `src/data/mockData.ts`; local demo state |
| Persistence | `localStorage`, key `qabs_workspace_data_v1` | Browser-local persistence, not authoritative customer storage |
| UI modes | landing, portal, store builder, billing, admin, template hub | Screens exist; this does not prove backend workflows |
| Preview status | `PreviewStatusBanner` is rendered by the root app | Keep release status visible and truthful |
| Local backup | `LocalBackupButton` is rendered by the root app | Local export is not a verified server backup |
| API clients | No `src/services/qabsApi.ts` or `src/services/qabsStudioApi.ts` was found at the inspected branch paths | Do not assume prior API contracts are wired into this root app |
| Cloudflare runtime | Worker source captures under `infrastructure/cloudflare/workers/` | Separate deployable services; not imported into the browser bundle |

## Important implementation findings

1. `AppContext.tsx` imports a large set of `INITIAL_*` values from `src/data/mockData.ts`. The root application is therefore a demonstration/local-state application until a verified API adapter replaces the authoritative data flow.
2. `AppContext.tsx` reads and writes `qabs_workspace_data_v1` in browser localStorage. Never treat this as secure or shared storage for customer identity, formation documents, payment records, invoices or cross-user tenant data.
3. `src/main.tsx` mounts one React application. Do not create a second competing frontend root.
4. `package.json` includes Express and dotenv dependencies although the inspected Vite entrypoint is a browser app. Determine whether these are needed by active scripts or server files before removing them.
5. The current CI workflow runs TypeScript, tests and Vite build. Its secret scan only checks two patterns under `src/`; the workflow's success message must not be interpreted as a comprehensive secret scan or security certification.
6. Existing API contract notes describe separate authentication models and must be reconciled against the exact Worker selected for the preview before wiring any UI flow.

## Repository organization rules

- `src/`: active browser application only.
- `src/components/`: reusable visual components and feature views.
- `src/context/`: UI/session state orchestration; do not make local mock data an implicit production persistence layer.
- `src/data/`: clearly labeled demo fixtures only; no customer records or secrets.
- `src/services/`: typed browser API clients only; no provider secrets and no server-only code.
- `infrastructure/cloudflare/workers/<worker-name>/`: source snapshots or independently buildable Worker packages. Mark snapshots vs deployable packages explicitly.
- `infrastructure/cloudflare/`: sanitized manifests, schema definitions, migration plans, dependency maps and runbooks.
- `legacy-imports/`: historical source snapshots for reference. Do not import from these paths at runtime or delete them until a complete reference/consumer scan and archival decision are recorded.

## Recommended sequence

1. Complete repository path inventory and identify active root files vs legacy imports.
2. Mark each Worker folder as `snapshot`, `deployable`, `partial` or `unverified`.
3. Select one preview authentication/session contract based on live isolated Worker evidence.
4. Define typed API schemas and contract tests before connecting AppContext.
5. Move only non-sensitive preferences to browser storage; server-side data remains in isolated D1/R2.
6. Add migration and rollback tests before any runtime consolidation.
7. Run CI and preview smoke tests; keep deployment and DNS changes separately approved.

## Explicit non-goals for this pass

No source files were moved or deleted. No package dependencies were removed. No API client was wired. No database, Worker, route, DNS, payment or production deployment was changed.
