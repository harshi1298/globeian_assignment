# Architecture

```mermaid
flowchart LR
  A[React and Vite] --> Q[TanStack Query]
  Z[Zustand session] --> H[Axios]
  Q --> H
  H -->|/api| N[NestJS modular monolith]
  N --> T[Public tracking]
  N --> G[JWT and role guard]
  G --> O[Orders, history and priorities]
  G --> U[Employees and quarantine]
  N --> S[Authentication and refresh]
  T --> P[Prisma]
  O --> P
  U --> P
  S --> P
  P --> D[(SQLite)]
```

The npm workspaces share TypeScript tooling. React Router separates public and staff routes. Tailwind CSS and shadcn/ui supply the form and card components. TanStack Query owns server data and invalidation. Zustand holds the current user and JWT in memory. Axios shares a single refresh attempt among concurrent requests and retries each failed protected request at most once.

Nest runs one API process. [Calendar](../backend/src/calendar.ts), [workflow](../backend/src/workflow.ts) and [ranking](../backend/src/priority.ts) keep the rules close to the tests. For a small team and a few dozen orders, calculating risk and ranking in memory avoids stale stored flags and scheduled jobs.

## Storage and consistency

The [Prisma schema](../backend/prisma/schema.prisma) defines five tables.

| Table | Responsibility |
| --- | --- |
| Order | Unique reference, normalized email, dates, stage, hold context, original import fingerprint and version |
| OrderHistory | One row per committed order version with old and new stage, action, reason, actor ID, display-name snapshot and UTC timestamp |
| User | Unique email, bcrypt hash, display name, role and active flag |
| RefreshSession | Token digest, user, family, expiry, revocation and replacement ID |
| ImportQuarantine | Restricted original payload, source row and validation reason |

[Orders.change](../backend/src/orders.ts) checks the requested version and transition, updates only the matching ID and version, increments the version and appends history in one Prisma transaction. A stale write returns 409. A failed history insert rolls back the change. Clients refresh before retrying. No audit events are invented for imported history.

## Environment and security

Setup creates `backend/.env` from [the example](../backend/.env.example). Restart the API after configuration changes.

| Variable | Local behavior |
| --- | --- |
| BUSINESS_DATE | 2027-01-11. Set a valid YYYY-MM-DD to recalculate risk and set the date for future transitions. |
| DATABASE_URL | file:./paper.db relative to the Prisma schema. Local setup targets backend/prisma/paper.db. |
| ORIGIN | http://127.0.0.1:5173. Vite proxies /api to loopback port 3000. |
| JWT_SECRET | Randomly generated on first setup. Keep private. |
| ACCESS_SECONDS | Defaults to 900 seconds. |

Passwords use bcrypt at cost 12. Login issues a JWT access token and a random opaque refresh token. Only the refresh digest is stored server-side. A seven-day HttpOnly, SameSite=Strict cookie is scoped to /api/auth. Secure is off for local HTTP and enabled for HTTPS. Authentication POSTs require JSON and the configured Origin. Login and tracking each have an independent limit of 30 requests per IP per minute. Rotating a refresh token consumes its predecessor transactionally. Replay revokes the family. Logout clears the browser session and revokes the family. Each access JWT names its refresh session family, and every protected request checks that the family is still live and the account active, so logout and role changes apply immediately. Unknown emails still cost one bcrypt comparison. Role or activation changes revoke refresh sessions.

## REST API

All paths below start with `/api`. Send JSON and a bearer access token for protected routes. Unknown DTO fields are rejected.

| Method and path | Access and behavior |
| --- | --- |
| GET /health | Public readiness |
| POST /tracking | Public. Submit reference and email. Returns only reference, service label, friendly status and target date, null when delivered. |
| POST /auth/login | Staff email and password. Returns accessToken and user and sets the refresh cookie. |
| POST /auth/refresh, POST /auth/logout | Same origin, refresh cookie and empty JSON object. Rotate or revoke. |
| GET /auth/me | Current employee profile |
| GET /orders | All staff. Optional stage and risk intersect. Returns businessDate, summary, matchedCount and orders. |
| GET /orders/:reference, GET /orders/:reference/history | All staff. Current details and newest-first events. |
| PATCH /orders/:reference/advance, /hold or /resume | Admin and Operator. Send expectedVersion as a nonnegative integer. Only hold also requires reason, 1–500 trimmed characters. |
| GET /priorities?limit=10 | All staff. Limit 1–10. Returns ranked open work, reasons and suggestions. |
| GET /admin/users, POST /admin/users | Admin only. Create with displayName, email, role and password of at least 12 trimmed characters and at most 72 bytes. |
| PATCH /admin/users/:id | Admin only. Send role or active. Self-lockout and removing the last active admin are blocked. |
| GET /admin/quarantine | Admin only. Source, row, reference, reason and timestamp. Raw payloads stay out of the response. |

Errors contain statusCode and message. Common statuses are 400 for invalid input, 401 for invalid credentials or sessions, 403 for denied actions, 404 for missing records or a mismatched tracking pair, 409 for conflicts, 413 for oversized bodies, 429 for throttling and 503 for unexpected service failures.

Back to [README](../README.md).
