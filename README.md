# PaperTrail

PaperTrail helps document-service staff decide what to work on today. Staff can see service deadlines, prioritize ten open orders and change stages with an audit trail. Customers get a separate status lookup without staff notes or internal risk scores.

[Watch the four-minute walkthrough](PaperTrail-demo.mp4) · [Timed script](DEMO_SCRIPT.md) · [Experiment notes](EXPERIMENTS.md) · [Test report](TEST_REPORT.md)

The silent video uses captioned captures from the working application. The order-change transaction walkthrough starts at 3:00.

## Run locally

Tested on Windows with Node.js 22.14.0 and npm 11.2.0. Use a recent Node 22 release (22.14 or newer), an internet connection for installation and free ports 3000 and 5173. Run these from the repository root in a development shell with no inherited DATABASE_URL.

```powershell
npm ci
npm run setup
npm run verify:dev
```

Wait for Nest to start, then open [PaperTrail](http://127.0.0.1:5173/). Use the numeric address shown here because the cookie origin is checked. If Windows blocks npm.ps1, use npm.cmd for the same commands.

- **Staff** — Open the generated file `backend/demo.local` privately in your editor. Choose the email and random password for ADMIN, OPERATOR or VIEWER. Keep this file out of screenshots and Git.
- **Customer** — Go to [Track an order](http://127.0.0.1:5173/track). Try the fictional pair `PT-1003` and `mei.tanaka@example.com`. The target is 12 January 2027. Change the reference to PT-1004 to see the generic mismatch.
- **Stop** with Ctrl+C. After setup, `npm run dev` restarts both services. Stop them before installing packages or regenerating Prisma on Windows.

Setup generates a local secret, generates the Prisma client, deploys the committed migration, imports [the original orders](data/orders.json) and creates demo accounts. A repeat run preserves changed orders and existing passwords. Keep the credential file with its database. Regenerating it alone cannot reset passwords. The verification command runs the isolated Jest suite, type-checks and builds both workspaces, then starts the servers only on success.

### First-run checks

| Total | Open | Late | At risk | On track | Delivered | Quarantined |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 12 | 11 | 4 | 4 | 3 | 1 | 0 |

On **Orders**, combine **On hold** and **Late** to find PT-1009. The cards count the entire dataset. **Priorities** initially lists PT-1009, PT-1001, PT-1012, PT-1010, PT-1002, PT-1003, PT-1007, PT-1008, PT-1011 and PT-1006. Changes persist, so these expectations apply to the original seed.

## Architecture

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

Nest runs one API process. [Calendar](backend/src/calendar.ts), [workflow](backend/src/workflow.ts) and [ranking](backend/src/priority.ts) keep the rules close to the tests. For a small team and a few dozen orders, calculating risk and ranking in memory avoids stale stored flags and scheduled jobs.

### Storage and consistency

The [Prisma schema](backend/prisma/schema.prisma) defines five tables.

| Table | Responsibility |
| --- | --- |
| Order | Unique reference, normalized email, dates, stage, hold context, original import fingerprint and version |
| OrderHistory | One row per committed order version with old and new stage, action, reason, actor ID, display-name snapshot and UTC timestamp |
| User | Unique email, bcrypt hash, display name, role and active flag |
| RefreshSession | Token digest, user, family, expiry, revocation and replacement ID |
| ImportQuarantine | Restricted original payload, source row and validation reason |

[Orders.change](backend/src/orders.ts) checks the requested version and transition, updates only the matching ID and version, increments the version and appends history in one Prisma transaction. A stale write returns 409. A failed history insert rolls back the change. Clients refresh before retrying. No audit events are invented for imported history.

### Environment and security

Setup creates `backend/.env` from [the example](backend/.env.example). Restart the API after configuration changes.

| Variable | Local behavior |
| --- | --- |
| BUSINESS_DATE | 2027-01-11. Set a valid YYYY-MM-DD to recalculate risk and set the date for future transitions. |
| DATABASE_URL | file:./paper.db relative to the Prisma schema. Local setup targets backend/prisma/paper.db. |
| ORIGIN | http://127.0.0.1:5173. Vite proxies /api to loopback port 3000. |
| JWT_SECRET | Randomly generated on first setup. Keep private. |
| ACCESS_SECONDS | Defaults to 900 seconds. |

Passwords use bcrypt at cost 12. The final implementation plan specifies a JWT access token and a random opaque refresh token. Only the refresh digest is stored server-side. A seven-day HttpOnly, SameSite=Strict cookie is scoped to /api/auth. Secure is off for local HTTP and enabled for HTTPS. Authentication POSTs require JSON and the configured Origin. Login and tracking each have an independent limit of 30 requests per IP per minute. Rotating a refresh token consumes its predecessor transactionally. Replay revokes the family. Logout clears the browser session and revokes the family. Each access JWT names its refresh session family, and every protected request checks that the family is still live and the account active, so logout and role changes apply immediately. Unknown emails still cost one bcrypt comparison. Role or activation changes revoke refresh sessions.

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

## Business rules and assumptions

- The receipt date is day zero. Count Monday through Friday, including weekday public holidays. Police certificates take 10 working days, apostilles 7 and fingerprinting 3. date-fns uses UTCDate for calendar arithmetic to avoid timezone shifts.
- An undelivered order is late after its due date, at risk from today through the next two working days, otherwise on track. Holds keep the original target. Delivered orders retain their historical due date and leave the open queue. For late open orders, customers see the original service date and a sentence explaining that the target has passed. Delivered orders and orders due today do not receive that warning.
- Received → Documents checked → Submitted → Issued → Delivered. A nonterminal stage can be put on hold. Resume restores the saved stage and clears active hold details. The reference date controls stageSince, so resuming restarts the time-in-stage tie-break. Marking an order delivered asks for confirmation because stages never move backwards. Audit timestamps use the actual clock.
- PT-1003 matches after email trimming and lowercasing. PT-1006 starts counting on Monday. PT-1007 and PT-1008 remain distinct. PT-1009 has a valid previous stage and a missing reason. Staff see a warning and can resume it. PT-1007 and PT-1008 look like a possible duplicate, but their references differ and nothing shows which is wrong, so both stay. I would ask operations before merging them.
- Invalid identities, services, required dates, invalid workflow states and conflicting references go to quarantine. Reimporting the same source row does not duplicate diagnostics.

## Part 2 — Choosing ten orders

Rank open orders by the earlier of the service target and the customer’s needed-by date. This surfaces customer commitments without changing the service risk label. For example, PT-1011 is on track for 22 January but needed on 14 January. Break ties by earlier service target, longer time in the current stage, then reference for repeatability. Show the first ten, with the reason and a suggested action for each.

A held order may deserve follow-up, so it stays eligible. This can produce a bad pick when an overdue order awaits an external authority and there is nothing useful to do today. It could displace a document ready for delivery. I would ask the operations lead which blockers are actionable, how firm customer dates are and whether estimated effort should influence the ten choices.

## Verification

| Command | Observed result on Windows |
| --- | --- |
| npm test | 26 Jest and Supertest tests in three suites, including the full stage/action matrix, fixture dates, calendar boundaries, privacy, RBAC, replay, employee lifecycle, invalid actions, ties, rollback and simultaneous writes. |
| npm run test:browser | Nine browser flows, including late notices, delivery confirmation, empty states, network recovery and a lost response after commit. Requires installed Google Chrome and free port 5188. |
| npm run lint | Passed |
| npm run build | Both TypeScript workspaces and the Vite bundle passed. Bundler warnings about ignored third-party use-client directives are nonfatal. |
| npm audit | Zero reported vulnerabilities at verification. Root overrides pin patched deepmerge-ts and effect versions for Prisma configuration. |

The final review ran on Windows with the native Prisma engine. See [the test report](TEST_REPORT.md). Both suites migrate disposable SQLite databases and remove them after testing. The browser suite uses headless Chrome, an ephemeral API port and its own generated employee passwords. The calendar was checked in India and America/Los_Angeles and with a changed reference date. The three startup commands also passed from a clean project copy.

### Phase 7 reliability and performance

[Backend checks](backend/src/reliability.spec.ts) cover an empty database, malformed and duplicate query fields, unauthenticated requests, forbidden employee writes and rate limiting. A simulated unavailable order table returns a generic 503 and recovers after restoration. The [transaction suite](backend/src/app.spec.ts) forces an audit failure and races two updates with the same version. Only one update can commit.

[Chrome tests](e2e/portal.spec.cjs) interrupt a tracking request, then successfully retry it. A separate scenario drops an advance response after the server commits. The UI blocks further changes until reload and shows a warning. History contains exactly one advance.

The performance test in npm test creates 40 synthetic open orders in a disposable database. Each authenticated endpoint receives one warm-up, 30 sequential requests and a burst of eight concurrent reads.

| Endpoint | Median | 95th percentile | Eight concurrent reads, total |
| --- | ---: | ---: | ---: |
| GET /api/orders | 9.1 ms | 13.0 ms | 35.6 ms |
| GET /api/priorities | 9.6 ms | 11.9 ms | 41.0 ms |

These are local Windows observations from one run. The test flags a p95 of at least one second or a burst lasting five seconds. The API calculates the common two-working-day horizon once per configured date and counts statuses during filtering. This benchmark covers the assignment workload. It does not predict sustained production capacity. The security checks are targeted regression tests.

## Learning and AI disclosure

I reviewed the requirements, compared technical approaches and confirmed 25 design decisions, including the distinction between customer urgency and service risk. NestJS, Prisma, date-fns and shadcn/ui were new to me. I focused on NestJS and Prisma.

Codex implemented most of the app and tests, including the late-order message, and prepared the captioned walkthrough. Claude reviewed the code and supplied fixes for request-body errors, login timing and delivery confirmation. AI also assisted with business research, planning, technical comparisons and documentation. The short intervals between commits reflect AI-assisted development. The submission history excludes private working documents.

### What the post-build experiments showed

Codex ran the following experiments after implementation at my request. The results describe the checks performed on this project. They do not establish independent authorship.

**NestJS** — The API uses validation pipes for request shape and guards for permissions. Removing the whitelist settings was expected to let extra fields through. Three tests saw 200 instead of 400.  
The confusing distinction was between authenticating a person and authorizing a change. Removing just the method restriction still rejected anonymous requests, but a signed-in viewer could advance an order. The class guard accepts all three roles.

**Prisma** — Order changes and audit inserts share one transaction. Moving the insert outside it was expected to leave a partial update if history failed.  
The forced failure left version 1 instead of 0. A version check prevents stale writes. The transaction prevents partial writes.

**date-fns** — The service clock counts weekdays after receipt. Friday, Saturday and Sunday receipts were all expected to start on Monday.  
For 8–10 January, all three reached day one on 11 January and day three on 13 January. This also explains the Saturday fixture.

**shadcn/ui** — The local Button component owns the default variant. Changing it was expected to affect presentation alone.  
Chrome measured a change from teal to purple. The same lookup passed before and after. All temporary edits were restored.

One correction to the AI output was test isolation. The tests passed in their original order, but a shuffled run showed that one case could resume a held order before another checked its original missing reason. Each Jest case now gets its own database.

**Time estimate.** The implementation and first verification occupied roughly 45 minutes of tool-assisted session time, followed by separate review and experiment sessions. This excludes earlier research and the candidate’s individual preparation, which were not timed.

## Limits and next steps

This is a local assignment demo with fictional records. SQLite and in-process rate limits suit one instance. A larger deployment would need managed secrets, HTTPS, durable backups, a retention policy for quarantine data, shared rate limits and pagination. Quarantine is read-only. Possible duplicates are not flagged in the app. Two tabs refreshing the same session at once can sign both out. Password recovery, automated notifications, holiday calendars and multi-tab refresh coordination are outside this version. The server runs locally. The holiday exercise stays on a separate practice branch.
