# PSLTS Redesign Implementation Plan

## Current state

Scaffold only. Legacy project remains untouched.

## Approved Phase 2 design decisions

- `MasterDataPage` is the shared page structure for Drivers, Delivery Sites, Suppliers, and Clients.
- `DataTable` is shared; no separate `DriverTable`, `SiteTable`, `SupplierTable`, or `ClientTable` initially.
- Add/edit uses a right-side drawer; the table remains visible.
- Delete uses a confirmation dialog.
- `SummaryCardRow` remains reusable but renders one total-count card initially.
- Summary counts come from mock record counts; status and compliance metrics are deferred.
- Resource config supplies verified Excel-derived columns, labels, field types, and business IDs.
- Mock service boundary comes before Flask/API work.
- Mobile drawer behavior is deferred (KIV) for a later phase.
- Database validation, status derivation, permissions, and soft-delete cutoff rules remain deferred to the database/API phase.
- Money values use decimal-safe boundaries: frontend/API represent input as strings, backend uses `Decimal`, and PostgreSQL later uses `NUMERIC(12,2)`; values with more than two decimal places are rejected.

## Phase 0 — Confirm baseline

Deliverable: agreed behavior and redesign docs.

Verify:

- `CURRENT_APP_BEHAVIOR.md` describes the legacy app.
- `REDESIGN_BRIEF.md` describes target behavior.
- No source code changed in legacy project.

Gate: stop if a planned feature conflicts with current business behavior.

## Phase 1 — React shell

Deliverable: runnable React app with Stitch-inspired layout.

Scope:

- sidebar navigation
- dashboard placeholder
- entity navigation
- responsive desktop/tablet structure
- reusable shell components, not one monolithic `App.jsx`

Verify: app starts locally; navigation works with fake routes/state.

## Phase 2 — Shared master-data mock UX

Deliverable: shared mock CRUD experience, with Drivers as the first working vertical slice.

Scope:

- verified resource schemas from the legacy Excel workbooks
- `MasterDataPage`
- `SummaryCardRow` with one total-count card
- shared `DataTable`
- shared add/edit drawer and form
- shared delete confirmation
- mock data service boundary
- Drivers first, then Delivery Sites, Suppliers, and Clients
- desktop drawer only; mobile drawer deferred

Verify: all four sections use the same CRUD structure and mock service; UX review before API work.

## Phase 2A — Frontend field validation

Status: verified; lint/build pass; manual drawer checks passed.

Manual verification result:

- required-field errors blocked invalid add/edit saves
- `12.5` and `12.50` accepted; `12.499` rejected
- valid records saved and appeared in the table
- delete/restore behavior remained unchanged
- all four master-data pages checked

Scope:

- required fields per resource
- numeric-only phone input
- MYR money fields displayed and checked to two decimal places
- represent money input as strings at frontend/API boundaries; reject more than two decimal places
- inline drawer validation messages
- keep uncertain Commission, Road Tax, and Inspection fields as strings
- no database or API validation yet

Files/actions:

- update `frontend/src/config/masterDataConfig.js` with validation metadata
- update `frontend/src/components/master-data/MasterDataDrawer.jsx` with validation and error display
- add focused frontend tests if test tooling exists; otherwise record manual checks

Test plan:

- empty required fields block save
- invalid phone input blocks save
- invalid money input blocks save
- valid add saves record
- valid edit updates record
- delete, restore, and cancel remain unchanged

Verification:

- run `npm.cmd run lint`
- run `npm.cmd run build`
- manually test add/edit for all four resources
- confirm errors appear beside affected fields and clear after correction

Success criteria: invalid records cannot save; valid records save; money values accept up to two decimal places without frontend floating-point conversion; existing CRUD behavior remains unchanged.

Risks/tradeoffs: validation rules may change after database design; uncertain fields stay intentionally permissive; decimal normalization remains a backend/DB responsibility.

## Phase 3 — Flask API contract

Deliverable: clean Flask JSON API for Drivers.

Status: implemented; Astra review passed; 15 backend tests pass; manual API-client check remains.

Scope:

- versioned REST routes
- request/response schemas
- consistent errors
- server-side search/sort/pagination
- business-ID uniqueness rules

Verify: API tests cover success, invalid input, duplicates, missing records, and pagination.

Technical design:

- Create a new Flask backend in this repository; leave the legacy Flask project untouched.
- Use an app factory so tests can create isolated Flask app instances.
- Use `/api/v1/` route prefix from the first endpoint.
- Return JSON only; keep response shapes stable for the React client.
- Keep route handlers thin: routes translate HTTP, schemas validate data, repositories store data.
- Use an in-memory repository in Phase 3; PostgreSQL starts in Phase 4.
- Use `201 Created` for successful create, `200 OK` for reads/updates/restores, and consistent `4xx` JSON errors.
- Keep authentication and permissions deferred to Phase 7.
- Keep React mock service active until the API contract is approved and connected in Phase 5.

Backend file structure:

```text
backend/
├─ app/
│  ├─ __init__.py
│  ├─ errors.py
│  └─ routes/
│     ├─ __init__.py
│     └─ drivers.py
├─ schemas/
│  ├─ __init__.py
│  └─ drivers.py
├─ repositories/
│  ├─ __init__.py
│  └─ drivers.py
├─ tests/
│  ├─ conftest.py
│  └─ test_drivers_api.py
├─ requirements.txt
└─ run.py
```

Phase 3 does not copy legacy Flask files. It ports verified behavior and field definitions into this structure.

## Phase 4 — Local PostgreSQL foundation

Deliverable: repeatable local database setup.

Status: verified; Astra review passed; local PostgreSQL migration and DB tests pass.

Scope:

- existing local PostgreSQL server
- SQLAlchemy models
- Alembic migrations
- money columns as PostgreSQL `NUMERIC(12,2)`; no integer-cents conversion
- UUID/internal IDs
- business IDs and constraints
- timestamps and row versions

Verify: fresh database can be created from migrations; schema matches API needs.

## Phase 4B — PostgreSQL API integration

Status: verified; Astra review passed; 24 backend tests pass against isolated `pslts_test`.

Scope:

- SQLAlchemy-backed Drivers repository
- PostgreSQL-backed Flask startup
- explicit `DATABASE_URL` and `TEST_DATABASE_URL`
- test database identity guard
- migration before DB tests
- transaction rollback and unique-ID conflict handling
- API contract preservation between in-memory and PostgreSQL repositories
- soft-delete, restore, deleted-ID reservation, timestamps, and row versions

Verification result: `pslts_dev` and `pslts_test` connections pass; migration applied to both; 9 PostgreSQL integration tests pass. DB-test cleanup targets only `pslts_test`.

## Phase 5 — Connect Drivers end to end

Deliverable: React Drivers UI backed by Flask + PostgreSQL.

Status: implemented; Astra final review passed; frontend checks pass.

Scope:

- replace Drivers fake data with Flask API calls; keep Sites, Suppliers, and Clients mock-backed
- API client for list, create, update, delete, and restore
- loading, empty, API-error, drawer-error, and delete-dialog error states
- server-side search and pagination
- stale-response protection and duplicate restore prevention
- Vite development proxy and environment-based API base URL
- frontend API and UI regression tests
- stale-edit detection remains deferred

Verification:

- Astra final code review: no issues found
- `npm.cmd run lint`: passes with one existing React set-state-in-effect warning in `MasterDataPage.jsx`
- `npm.cmd run test`: 12 tests pass
- `npm.cmd run build`: passes
- backend integration coverage already passes against isolated `pslts_test`

Success criteria: Drivers UI loads and mutates through the Flask/PostgreSQL path; failed mutations preserve user context; search, pagination, delete/restore, and request-state behavior are covered by automated tests.

Remaining limitation: browser-level manual verification and stale-edit detection are deferred.

## Phase 6 — Generalize master data

Deliverable: Sites, Suppliers, and Clients CRUD.

Status: implemented; Astra final review passed; backend and frontend checks pass.

Prerequisite: approve the field matrix below after comparing it with the legacy Excel files and legacy implementation. No Phase 6 schema/API implementation starts before this check.

Source verification result: Excel headers match the candidate matrix for Delivery Sites, Suppliers, and Clients. Legacy HTML marked only business IDs as required; the additional name/origin/destination requirements are intentional redesign rules from the approved matrix.

Candidate field matrix:

| Entity | Fields | Required | Unique ID | Money fields | Type notes |
|---|---|---|---|---|---|
| Delivery Sites | `SITE_NO`, `ORIGINATE`, `DESTINATE`, `GOODS`, `GROSS_PRC`, `NET_PRC`, `CLIENT_NO` | `SITE_NO`, `ORIGINATE`, `DESTINATE` | `SITE_NO` | `GROSS_PRC`, `NET_PRC` | money uses `NUMERIC(12,2)`; other uncertain fields stay strings |
| Suppliers | `SUPPLIER_NO`, `NAME`, `TELEPHONE`, `CONTACT`, `GOODS`, `TERMS`, `CURR_BAL` | `SUPPLIER_NO`, `NAME` | `SUPPLIER_NO` | `CURR_BAL` | phone stores raw digits; money uses `NUMERIC(12,2)` |
| Clients | `CLIENT_NO`, `NAME_CO`, `CONTACT`, `CONTACT_NO`, `ADDRESS_1`, `ADDRESS_2`, `POSTCODE`, `CITY` | `CLIENT_NO`, `NAME_CO` | `CLIENT_NO` | none | phone stores raw digits; other fields stay strings |

Scope:

- separate tables
- verified field mappings
- entity-specific resource configuration
- shared table/form patterns
- same list, create, update, delete, restore, search, and pagination contract as Drivers
- no filter feature in this phase

Validation ownership:

- React: immediate required, phone, and money feedback.
- Flask: authoritative request validation and field allowlists.
- PostgreSQL: `NOT NULL`, unique IDs, soft-delete rules, and numeric precision.
- Money accepts at most two decimal places.
- Phone fields accept raw digits only.
- Uncertain non-money fields remain strings.

Technical design:

- Add `backend/models/{delivery_site,supplier,client}.py`.
- Add entity schemas and route modules under `backend/schemas/` and `backend/app/routes/`.
- Add entity repositories under `backend/repositories/`, preserving the Drivers contract.
- Add one Alembic migration for the three tables.
- Extend the frontend API client with per-resource field allowlists.
- Keep `MasterDataPage`, `DataTable`, `MasterDataDrawer`, delete, restore, and request-state behavior shared.

Verify: fresh migration creates all three tables; each entity passes PostgreSQL CRUD, duplicate-ID, validation, delete, restore, search, and pagination tests; existing Drivers tests remain passing.

Success criteria: browser-facing React flows use the same shared structure; API and PostgreSQL persistence work for all four entities; no mock data remains for connected resources; field mappings match the approved legacy matrix.

Risks/tradeoffs: legacy Excel names may differ from current config; schema changes wait for field-matrix confirmation; no filter or mobile behavior is added here.

Verification result: `42 passed` backend tests against isolated `pslts_test`; `19 passed` frontend tests; frontend lint passes; frontend production build passes. Optional browser smoke check remains deferred.

## Phase 7 — Auth, permissions, deletion, audit

Deliverable: protected multi-user app.

Implementation order: Flask/PostgreSQL security foundation first; React login/session integration second.

Scope:

- email/password login, validation, reset
- `Admin` and `Editor` roles
- server-side web sessions with secure cookies and CSRF protection
- same-day deleting-user restore
- post-cutoff admin restore
- immutable audit records
- user management

Assumptions and decisions:

- Flask owns authentication; Supabase Auth remains deferred.
- Password hashes use Werkzeug `scrypt`; plaintext passwords never persist.
- Reset tokens are random, hashed before storage, single-use, and expire after 30 minutes.
- Reset requests always return the same response for known and unknown emails.
- Reset requests are rate-limited by email and client IP.
- Development uses a local reset-token delivery adapter; production email delivery is a later deployment decision.
- Sessions use a database `user_sessions` table with opaque random tokens; only the token is stored in the `HttpOnly` cookie.
- Session cookies use `HttpOnly` and `SameSite=Lax`; `Secure=False` for local/test HTTP and `Secure=True` for production HTTPS; session lifetime is 8 hours; logout revokes the session; login rotates the session.
- CSRF uses a synchronizer token: random token hash stored on the session row, raw token returned by authenticated `GET /api/v1/auth/csrf`, frontend sends it in `X-CSRF-Token`, and Flask compares it to the current session hash using constant-time comparison.
- CSRF token rotates with login/session rotation; missing or invalid tokens reject state-changing requests with `403`.
- Anonymous login/reset requests use a short-lived pre-auth double-submit token: anonymous `GET /api/v1/auth/csrf` returns the token and sets a matching non-HttpOnly `preauth_csrf` cookie; login/reset requests require matching cookie and `X-CSRF-Token`; successful login replaces it with the authenticated synchronizer token.
- Pre-auth cookie uses `Path=/api/v1/auth`, `Max-Age=600`, `SameSite=Lax`, and environment-based `Secure` (`False` local/test HTTP, `True` production HTTPS); each CSRF GET rotates it; successful login clears it; expired/missing cookies reject login/reset.
- Password policy: 12–128 characters; reject empty/all-whitespace values; preserve entered characters without trimming or case normalization; apply same policy to reset-password.
- Persist timestamps in UTC; same-day cutoff uses `Asia/Kuala_Lumpur` business date.

Authorization matrix:

| Action | Anonymous | Editor | Admin |
|---|---:|---:|---:|
| Login/reset request | yes | yes | yes |
| Read master data | no | yes | yes |
| Create/update master data | no | yes | yes |
| Delete master data | no | yes | yes |
| Restore own same-day deletion | no | yes | yes |
| Restore after cutoff or another user deletion | no | no | yes |
| User management | no | no | yes |
| Audit read | no | no | yes |
| Audit write | system only | system only | system only |

Restore rules:

- Delete records `deleted_at` and `deleted_by_user_id`.
- Restore clears both `deleted_at` and `deleted_by_user_id`.
- Editor may restore own deletion while current business date equals deletion business date.
- Admin may restore any eligible deleted record, including post-cutoff records.
- Restore endpoint checks ownership, role, and cutoff server-side.

Audit design:

- Fields: `id`, `actor_user_id`, `action`, `entity`, `record_id`, `business_id`, `before_data`, `after_data`, `succeeded`, `created_at`.
- Master-data before/after payloads use explicit field allowlists; user/auth audit events never store `password_hash`, reset tokens, session tokens, CSRF tokens, or other secrets.
- Record successful and failed authenticated mutations.
- Add indexes for actor, entity/record, action, and timestamp.
- No application update/delete route for audit rows.
- Database trigger rejects audit-row updates and deletes; production migration owner differs from runtime app role, and runtime role has insert/select only on audit rows.

User-management design:

- Admin creates user with normalized lowercase unique email and selected role.
- New user receives reset/invite flow; no plaintext initial password is stored or returned.
- Admin can deactivate/reactivate users; deactivation revokes all active sessions.
- Role changes revoke all active sessions so permissions refresh immediately.

Authentication schema:

- `users`: `id` UUID primary key; `email` varchar(320) not-null; unique index on `lower(email)`; `password_hash` varchar(255) not-null; `must_reset_password` boolean not-null default false; `role` varchar with `Admin`/`Editor` check and `Editor` default; `is_active` boolean not-null default true; UTC `created_at`/`updated_at` with timestamp defaults.
- `user_sessions`: UUID `id`; `user_id` UUID foreign key with `ON DELETE RESTRICT`; `token_hash` varchar(255) unique/not-null; `csrf_token_hash` varchar(255) not-null; UTC `created_at`/`last_seen_at` defaults; UTC `expires_at` not-null; nullable `revoked_at`; indexes on user, expiry, and active token.
- `password_reset_tokens`: UUID `id`; `user_id` UUID foreign key with `ON DELETE RESTRICT`; `token_hash` varchar(255) unique/not-null; UTC `created_at` default; UTC `expires_at` not-null; nullable `used_at`; `requested_ip` varchar(45); indexes on user and expiry.
- `audit_logs`: fields listed above, foreign key to actor where available, indexes listed above, immutable trigger.
- `audit_logs`: UUID `id` primary key; nullable UUID `actor_user_id` foreign key `ON DELETE SET NULL`; `action` and `entity` varchar not-null, including explicit values for auth/system events; nullable `record_id` UUID and `business_id` varchar; nullable `before_data`/`after_data` JSONB; `succeeded` boolean not-null; nullable redacted `failure_code`; UTC `created_at` default; trigger function rejects update/delete; runtime app role has insert/select only.
- Master-data `deleted_by_user_id` is nullable UUID with foreign key to `users(id)` and `ON DELETE SET NULL` on all four tables; `deleted_at` remains UTC timestamp; tests verify delete sets both and restore clears both.
- Migration creates tables/constraints/indexes in dependency order; downgrade removes audit trigger, audit table, reset/session tables, users, and auth foreign keys in reverse order.

First-Admin bootstrap:

- Add `backend/scripts/bootstrap_admin.py` CLI.
- Command prompts for email and hidden password input; password never appears in command arguments or logs.
- Command succeeds only when no active Admin exists; subsequent runs refuse without modifying data.
- Admin-created invite users receive a generated unusable password hash, `must_reset_password=true`, and a reset/invite token; no temporary plaintext password or nullable password hash.
- `must_reset_password=true` blocks normal sessions and protected routes; reset succeeds only by valid token, then atomically updates `password_hash`, clears `must_reset_password`, marks token used, and revokes prior sessions.
- Invite delivery adapter receives normalized email plus reset URL containing the raw one-time token; production adapter sends email without exposing token in API responses/logs; local/test adapter writes token only to an in-memory test sink.
- Creating a new invite invalidates prior outstanding reset tokens for that user.
- Bootstrap test covers first Admin creation, duplicate refusal, password hash storage, and no plaintext secret persistence.

Files/actions:

- Add `backend/models/user.py`, `backend/models/user_session.py`, `backend/models/password_reset_token.py`, and `backend/models/audit_log.py`.
- Add `backend/auth/passwords.py`, `backend/auth/sessions.py`, `backend/auth/permissions.py`, and `backend/auth/csrf.py`.
- Add `backend/schemas/auth.py` and `backend/app/routes/auth.py`.
- Add `backend/migrations/versions/0003_add_auth_tables.py`.
- Add `deleted_by_user_id` to master-data models and migration.
- Add authorization checks to existing CRUD/restore routes.
- Add `frontend/src/api/authApi.js`, auth context/session state, login/reset views, and protected UI actions.
- Configure local/test cookie flags separately from production HTTPS settings.

Test plan:

- Login success, wrong password, inactive user, logout, expiry, and session rotation.
- Cookie flags, CSRF success/failure, session fixation, and revoked-session rejection.
- CSRF token issuance, session binding, rotation, missing-token rejection, and wrong-session-token rejection.
- Reset token hashing, expiry, single-use replay rejection, rate limits, and account-enumeration protection.
- Full authorization matrix, including direct API bypass attempts.
- Same-day ownership restore and admin post-cutoff restore.
- Audit before/after data, failed actions, indexes, and database immutability trigger.
- Audit redaction tests; direct database update/delete failure as runtime app role.
- Delete sets actor metadata; restore clears actor metadata; ownership/cutoff transitions for every master-data route.
- Admin invite/create, email normalization, deactivation, reactivation, and role-change session revocation.
- First-Admin bootstrap command, duplicate refusal, and clean-database startup.
- Admin-created invite flow, unusable generated hash, required reset, and no plaintext password persistence.
- Forced-reset access block, atomic reset/token consumption, delivery-adapter contract, and prior-token invalidation.
- Existing master-data and Drivers tests remain passing.

Verification: run fresh migration against isolated `pslts_test`; run backend security/integration tests; run frontend tests/lint/build; inspect redacted logs for absent passwords/tokens; verify React login flow against Flask API.

Success criteria: every protected API route enforces identity and role; session invalidation works; reset security controls pass; restore cutoff rules pass; audit rows are complete and immutable; browser login and protected CRUD work.

Risks/tradeoffs: custom Flask auth increases security maintenance versus Supabase; local reset delivery is not production email; business timezone must remain confirmed before implementation; server-side sessions add one database table and lookup per request.

## Phase 8 — Dashboard

Deliverable: useful operational dashboard.

Initial scope:

- counts by entity
- recently added entries
- recent changes
- loading, empty, error, and refresh states

Verify: dashboard reads real API data; no realtime dependency.

## Phase 9 — Excel migration and fallback

Deliverable: safe Excel import/export workflow.

Scope:

- admin upload
- preview and row-level validation
- duplicate handling
- import summary
- original-file retention
- export for offline fallback

Verify: test workbooks import without silent data loss.

## Phase 10 — Online deployment

Deliverable: online-first deployment proof of concept.

Scope:

- hosted PostgreSQL candidate
- backend hosting
- frontend hosting
- HTTPS and environment secrets
- backup and spend controls

Verify: deployed app passes smoke tests; local development remains reproducible.

## Deferred

- FastAPI evaluation
- Django evaluation
- Kotlin Android client
- Kotlin/Ktor backend
- automatic Excel/database synchronization
- realtime updates
- advanced analytics

## Action, test, and verification plan

Every phase follows: implement smallest slice → run focused tests → verify exit gate → review before next phase.

### Phase 0

Action: compare legacy behavior, redesign brief, and planned scope.

Test: document review; no runtime test.

Verify: decisions and non-goals are explicit; legacy source unchanged.

### Phase 1

Action: initialize React; build sidebar, routes/state, dashboard placeholder, entity navigation.

Test: build/lint; navigation smoke test at desktop and tablet widths.

Verify: app starts from a clean checkout; every planned nav item renders; no backend dependency.

### Phase 2

Action: define verified Excel-derived schemas; add mock data/service boundary; build `SummaryCardRow`, `SummaryCard`, `DataTable`, `MasterDataPage`, add/edit drawer/form, and delete confirmation. Connect Drivers first, then the remaining three resources.

Test: schema/config checks; render each resource; total-count card; search; add; edit; delete; restore; cancel; empty state; resource isolation.

Verify: all four sections use shared CRUD components and mock services; one total card renders per section; desktop drawer UX approved. Mobile drawer behavior remains deferred.

### Phase 3

Action: create Flask app, versioned routes, schemas, error format, and in-memory/test repository.

Test: API tests for list, search, sort, pagination, create, update, duplicate, missing record, soft-delete, restore.

Verify: API contract matches frontend needs; tests run without PostgreSQL.

### Phase 4

Action: verify local PostgreSQL; add SQLAlchemy models, Alembic migrations, constraints, timestamps, UUIDs, and versions.

Test: migration upgrade from empty DB; downgrade where supported; constraint tests; fresh database setup.

Verify: clean database reproduces schema exactly; no manual schema steps.

### Phase 5

Action: replace Drivers fake repository with PostgreSQL repository; connect React API client.

Test: backend integration tests against test DB; frontend API-mocking tests; end-to-end Drivers CRUD.

Verify: add/edit/delete/restore/search/pagination work across browser → Flask → PostgreSQL.

### Phase 6

Prerequisite: compare the candidate field matrix against old Excel files and legacy code; record approved names, required/null rules, types, money fields, unique IDs, and source mapping.

Files: `backend/models/`, `backend/schemas/`, `backend/repositories/`, `backend/app/routes/`, `backend/migrations/versions/0002_create_master_data_tables.py`, `backend/tests/`, `frontend/src/api/`, `frontend/src/config/masterDataConfig.js`, `frontend/src/components/master-data/`.

Action: add delivery sites, suppliers, and clients one entity at a time using the existing Drivers contract and shared React structure.

Test: fresh test-database migration; per-entity CRUD persistence, required/null rules, unique IDs, numeric precision, raw-digit phones, delete/restore, search, pagination, legacy-name mapping, and Drivers regression tests.

Verify: every entity persists correctly through API and PostgreSQL; frontend tests, lint, and build pass. Optional browser smoke check covers one representative CRUD/restore flow per entity; no filter check because filtering is deferred.

Go gate: four entities behave consistently without entity-specific regressions.

### Phase 7

Sequence: implement Flask/PostgreSQL auth foundation first; then connect React login/session UI.

Files: `backend/models/user.py`, `backend/models/user_session.py`, `backend/models/password_reset_token.py`, `backend/models/audit_log.py`, `backend/auth/`, `backend/schemas/auth.py`, `backend/app/routes/auth.py`, `backend/migrations/versions/0003_add_auth_tables.py`, existing protected routes, `backend/tests/`; then `frontend/src/api/authApi.js`, auth context, login/reset views, and protected actions.

Action: add users, password hashing, reset tokens, server-side sessions, CSRF checks, roles, protected routes, restore ownership/cutoff, audit writes, and user admin.

Automated tests: login/logout/expiry/rotation; cookie flags; CSRF success/failure; session fixation; disabled sessions; reset expiry/replay/rate limits/enumeration; authorization matrix; restore cutoff; audit completeness and immutability.

Manual verification: optional browser login/logout/reset and Editor/Admin flows after automated checks; no production email delivery in this phase.

Go gate: server rejects unauthorized requests even when UI controls are bypassed; no passwords/tokens in logs or client storage; audit matches mutations; existing CRUD tests remain passing.

KIV / P2 issues:
1. Pre-auth CSRF expiry currently uses process-local memory; replace with shared storage or signed expiring tokens before multi-worker deployment.
2. Failed authenticated mutations do not yet create audit records for validation, CSRF, duplicate, and forbidden-restore failures.
3. Add PostgreSQL auth integration tests for login/session rotation, expiry/revocation, reset replay, CSRF binding, restore authorization, and audit rollback.
4. Coordinate CSRF token restoration across browser tabs; current session token rotation can invalidate another tab.
5. Display logout failures in the Topbar; current rejected logout requests have no visible feedback.
6. Add explicit frontend/backend email-format validation with visible in-page field feedback; current invalid email format has no custom message.
7. Improve login pending/error feedback: disable or grey out email/password inputs while submitting, retain `Signing in...`, and make failures more visible.
8. Show password requirement guidance: minimum 12 characters, with visible validation feedback before submission.
9. Show rate-limit feedback: `Too many attempts. Try again in about 1 minute.` for login throttling.
10. Add visible invalid-email feedback to the forgot-password form; current browser validation silently blocks submission.
11. Change the top-right avatar from immediate logout to an account dropdown with `Settings` and `Log out` as the final option.
12. Add URL-based page routing so Dashboard, Drivers, Delivery Sites, Suppliers, and Clients support refresh, browser navigation, and direct links.
13. Add GET-request rate limiting or caching only if usage grows; current master-data reads rely on authentication and pagination limits.
14. Add database-unavailable timeout handling on both sides: PostgreSQL connection/query timeout in Flask and fetch timeout/error feedback in React. Replace delayed `Server returned an invalid response.` with a clear database-unavailable message and retry guidance.

Manual verification status:
1. User smoke-tested master-data CRUD; behavior appears correct.
2. User verified logout in one tab invalidates another tab after its next API request.

### Phase 8

Action: add dashboard API queries and React widgets for counts, recent entries, and Admin-only recent changes.

Test: query correctness with seeded fixtures; empty/error states; permission visibility; refresh recovery; load/performance sanity check.

Verify: metrics match database facts; manual refresh works; no realtime dependency.

### Phase 9

Action: add admin Excel upload, preview, mapping, validation, import summary, retention, and export.

Test: valid workbook, duplicate rows, malformed fields, missing columns, empty workbook, partial failure, re-import.

Verify: no silent data loss; rejected rows explain why; original file and summary retained.

### Phase 10

Action: deploy frontend/API/database candidate; configure HTTPS, environment secrets, backups, and spend controls.

Test: production smoke tests, login, CRUD, restore, audit, import/export, backup/restore rehearsal.

Verify: deployed app works from clean browser; secrets absent from repository; local setup remains reproducible; rollback path documented.

## Execution runbook

Each phase follows: action → automated test → manual verification → go/stop gate.

### Phase 0 — Runbook

- Files: `docs/CURRENT_APP_BEHAVIOR.md`, `docs/REDESIGN_BRIEF.md`.
- Action: compare legacy behavior against planned behavior.
- Test: document review only; no app execution.
- Manual verification: confirm scope, assumptions, non-goals, and legacy boundary.
- Go gate: proceed only when no business rule is silently changed.

### Phase 1 — Runbook

- Files: `frontend/package.json`, `frontend/src/`, `frontend/index.html`.
- Action: initialize React; extract `AppLayout`, `Sidebar`, `Topbar`, `MetricCard`, `Panel`, and `ActivityRow`; build dashboard placeholder and entity navigation.
- Commands: `npm install`, `npm run dev`, `npm run build`, `npm run lint`.
- Automated tests: shell renders; each nav route resolves; build passes.
- Manual verification: desktop/tablet layout, active nav, browser refresh, empty dashboard, reusable component boundaries.
- Go gate: shell approved; `App.jsx` remains orchestration only; no backend dependency.

### Phase 2 — Runbook

- Files: `frontend/src/config/masterDataConfig.js`, `frontend/src/data/masterData.js`, `frontend/src/services/masterDataService.js`, `frontend/src/components/master-data/`, and resource wiring in `frontend/src/App.jsx`.
- Action: define verified schemas; build shared total card, table, page, drawer/form, delete dialog, and mock service; connect Drivers first, then Sites, Suppliers, and Clients.
- Commands: `npm run build`, `npm run lint`; component test command after test tooling is added.
- Automated tests: schema headers, total count, resource rendering, search, add, edit, delete, restore, cancel, empty state, and resource isolation.
- Manual verification: table remains visible behind drawer; drawer open/close; confirmation behavior; desktop width; no mobile drawer work in this phase.
- Go gate: all four resources use shared CRUD structure; UX approved before Flask/API payloads are frozen.

### Phase 2A — Runbook

- Files: `frontend/src/config/masterDataConfig.js`, `frontend/src/components/master-data/MasterDataDrawer.jsx`, and frontend tests if available.
- Action: add config-driven required/type rules; validate before mock-service save; render field-level errors.
- Automated tests: required fields, phone digits, up-to-two-decimal money, rejection of more than two decimals, valid add, valid edit, and unchanged delete/restore.
- Manual verification: test each resource drawer; correct invalid values; confirm errors clear; confirm valid records save.
- Go gate: validation works consistently across all four resources; no API/DB work included.

### Phase 3 — Runbook

- Files: `backend/app/`, route modules, schemas, repository interface, `backend/tests/`.
- Action: create Flask app factory, versioned Drivers routes, schemas, error handler, in-memory test repository.
- Commands: `python -m pytest`, Flask local run command.
- Automated tests: status codes, response shapes, duplicate conflict, invalid fields, missing record, search, sort allowlist, pagination, soft-delete, restore.
- Manual verification: inspect JSON with API client; compare payloads with React fake data.
- Go gate: API contract matches frontend exactly; tests do not require PostgreSQL.

### Phase 4 — Runbook

- Files: `backend/models/`, `backend/migrations/`, `backend/config.py`, `backend/.env.example`.
- Action: verify local PostgreSQL; add SQLAlchemy models; create Alembic revisions; add constraints/indexes.
- Commands:
  - create local database `pslts` using pgAdmin or `createdb pslts`
  - from PowerShell, set `$env:DATABASE_URL = 'postgresql+psycopg://USER:PASSWORD@localhost:5432/pslts'`
  - note: `.env.example` documents the variable; it is not loaded automatically
  - from `backend/`, run `alembic upgrade head`
  - run `py -m pytest`
  - rollback with `alembic downgrade -1`, then rerun `alembic upgrade head`
- Automated tests: empty-DB upgrade, downgrade where supported, unique ID, UUID, timestamps, version, nullable deletion.
- Manual verification: inspect tables, indexes, constraints, and connection settings.
- Go gate: fresh database reproduced from migrations only.

### Phase 5 — Runbook

- Files: `backend/repositories/`, `backend/services/`, `frontend/src/api/`, integration tests.
- Action: replace fake repository with PostgreSQL; connect React API client; add loading/error states.
- Commands: start DB, apply migrations, start Flask, start React, run backend/frontend/end-to-end tests.
- Automated tests: create/read/update/search/filter/delete/restore, stale-version rejection, rollback on failure.
- Manual verification: browser mutation, refresh persistence, network error, empty state.
- Go gate: browser → Flask → PostgreSQL Drivers workflow passes on fresh DB.

### Phase 6 — Runbook

- Prerequisite: compare the candidate field matrix against old Excel files and legacy code; record approved names, required/null rules, types, money fields, unique IDs, and source mapping.
- Files: entity models, schemas, routes, repositories, migration, backend tests, frontend API/config/components.
- Action: add delivery sites, suppliers, and clients one entity at a time using the existing Drivers contract and shared React structure.
- Commands: fresh test-database migration, full backend tests, frontend tests, production build.
- Automated tests: fresh migration, per-entity CRUD persistence, required/null rules, unique IDs, numeric precision, raw-digit phones, delete/restore, search, pagination, legacy-name mapping, and Drivers regression tests.
- Manual verification: optional browser smoke check for one representative CRUD/restore flow per entity; no filter check because filtering is deferred.
- Go gate: every entity persists correctly through API and PostgreSQL; all four entities behave consistently without entity-specific regressions.

### Phase 7 — Runbook

- Files: auth service, user model, session middleware, permission checks, audit service, security tests.
- Action: add invite/login/reset, roles, protected routes, cutoff restore, audit writes, user admin.
- Commands: backend tests, security tests, dependency audit command selected for project.
- Automated tests: wrong password, reset, disabled user, role bypass, CSRF/session behavior, cutoff, restore ownership, audit completeness.
- Manual verification: login/logout/reset; Editor/Admin UI; expired restore; audit filters; secret-free logs.
- Go gate: server rejects unauthorized requests even when UI controls are bypassed.

### Phase 8 — Runbook

- Files: dashboard query/service routes, dashboard React feature, fixtures.
- Action: add counts, recent entries, and Admin-only recent changes.
- Commands: backend tests, frontend tests, production build.
- Automated tests: count correctness, date ordering, role visibility, empty/error states, and refresh recovery.
- Manual verification: compare dashboard totals with tables; verify Admin/Editor recent-change visibility; manual refresh; slow query behavior.
- Go gate: metrics match database facts; recent changes never expose raw audit data; realtime not required.

### Phase 9 — Runbook

- Files: import/export service, mapping rules, upload UI, import tests, retention storage.
- Action: parse workbook, map names, preview, validate, commit accepted batch, retain source/summary.
- Commands: import fixture test suite; export comparison check.
- Automated tests: valid file, missing columns, malformed values, duplicate rows, repeated import, empty file, partial rejection.
- Manual verification: preview errors, approve/cancel, inspect summary, reopen export.
- Go gate: no silent partial import; rejected rows explain failure.

### Phase 10 — Runbook

- Files: deployment config, env templates, CI checks, operations docs.
- Action: deploy frontend/API/DB candidate; configure HTTPS, secrets, backups, spend alerts, health checks.
- Commands: CI build/test, deployment, smoke-test, rollback commands.
- Automated tests: build artifacts, migration check, health endpoint, protected API smoke tests.
- Manual verification: fresh-browser login, CRUD, restore, audit, import/export, backup/restore rehearsal.
- Go gate: deployed app works; secrets absent from Git; rollback documented.
