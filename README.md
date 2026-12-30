# PaperTrail

PaperTrail helps document-service staff decide what to work on today. Staff can see service deadlines, prioritize ten open orders and change stages with an audit trail. Customers get a separate status lookup without staff notes or internal risk scores.

[Watch the four-minute walkthrough](PaperTrail-demo.mp4) · [Timed script](DEMO_SCRIPT.md) · [Learning and AI use](#learning-and-ai-disclosure) · [Test report](TEST_REPORT.md)

For a quick review, follow **PT-1009** from the staff queue at 0:25 to the customer view at 1:55. The same order tells staff that a hold reason is missing and tells the customer that the target has passed. At 3:00 the walkthrough follows an order change into [the transaction](backend/src/orders.ts#L68-L98). [Try the failure case](EXPERIMENTS.md) to see what happens when history cannot be saved.

The captioned video predates the latest interface and ranking. Today, PT-1009 ranks tenth because it is on hold. Risk cards now filter orders, delivery uses a named confirmation dialog and history appears as a timeline. The transaction walkthrough at 3:00 still applies.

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

On **Orders**, combine **On hold** and **Late** to find PT-1009. The cards count the entire dataset. **Priorities** initially lists PT-1001, PT-1012, PT-1010, PT-1002, PT-1003, PT-1007, PT-1008, PT-1011, PT-1006 and PT-1009. Changes persist, so these expectations apply to the original seed.

### How the interface works

- **Orders.** Select a risk card to filter, then select it again to clear it. The check mark and pressed state show the selection. The URL remembers risk, stage and sort direction. Only risk and stage go to the orders endpoint. Searches run on the returned rows and clear when you leave the page, keeping customer names out of URLs.
- **Priorities.** Each recommendation is a single link. Tab to it and press Enter. The API supplies the ranking, action, reason and deadlines. Staff see a warning if the source omitted a hold reason.
- **Order details.** A hold appears at the saved step. The dialog initially focuses Cancel before a final delivery. If an update loses its response, reload and review the timeline before acting. Retry buttons for reads never repeat an order change.
- **Tracking.** The public view renders the server's status and target date. It has no access to the employee timeline. Delivered orders have no active target.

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
- PT-1003 matches after email trimming and lowercasing. PT-1006 starts counting on Monday.
- Invalid identities, services, required dates, invalid workflow states and conflicting references go to quarantine. Reimporting the same source row does not duplicate diagnostics.

### Decisions I confirmed

| Case | Choice and consequence | What I would ask operations |
| --- | --- | --- |
| PT-1007 and PT-1008 look identical apart from reference | Flag both as **Possible duplicate** for staff. Keep each reference, history and position in the queue. | What evidence would let staff merge two references safely? |
| PT-1009 has no hold reason | Preserve the gap and flag it to staff. The saved stage makes resume possible. Require a reason for every new hold so the gap cannot recur through the API. | Who should verify that the blocker has cleared? |
| PT-1011 is needed before its service target | Use 14 January to rank it and 22 January to judge lateness. This gives staff an earlier reminder without misreporting a missed promise. | Is the customer's date a firm commitment or a preference? |

## Part 2 — Choosing ten orders

Start with open orders. Put those that can move forward ahead of held ones so operators can act on the list immediately. Within each group, use the earlier of the service target and the customer’s needed-by date. Break ties by earlier service target, then longer time in the current stage, then reference. Show ten orders with a reason and next action.

PT-1009 is still late while paused. Nine unblocked orders come first, so it ranks tenth. Resuming it returns it to first place on the original dataset. PT-1007 and PT-1008 occupy two slots because two legitimate requests can look alike.

A failure case is an overdue hold that a quick phone call could resolve. Ten unblocked orders could keep it off the list indefinitely. I would ask the operations lead which holds staff can resolve and whether to reserve a daily follow-up slot.

## Verification

| Command | Observed result on Windows |
| --- | --- |
| npm test | 29 Jest and Supertest tests in three suites, including the full stage/action matrix, fixture dates, calendar boundaries, privacy, RBAC, replay, employee lifecycle, invalid actions, ties, rollback and simultaneous writes. |
| npm run test:browser | 15 Chrome flows covering duplicate warnings, sign-out recovery, mobile filters, keyboard access, delivery confirmation, privacy, retries, version conflicts and lost responses. Requires installed Google Chrome and free port 5188. |
| npm run lint | Passed |
| npm run build | Both TypeScript workspaces and the Vite bundle passed. Bundler warnings about ignored third-party use-client directives are nonfatal. |
| npm audit | Zero reported vulnerabilities at verification. Root overrides pin patched deepmerge-ts and effect versions for Prisma configuration. |

The latest checks ran on Windows in a fresh local clone of submission commit `b392e69` with the native Prisma engine. See [the test report](TEST_REPORT.md). Both suites migrate disposable SQLite databases and remove them after testing. The browser suite uses headless Chrome, an ephemeral API port and its own generated employee passwords. The calendar was checked in India and America/Los_Angeles and with a changed reference date. The three startup commands also passed from a clean project copy.

### Phase 7 reliability and performance

[Backend checks](backend/src/reliability.spec.ts) cover an empty database, malformed and duplicate query fields, unauthenticated requests, forbidden employee writes and rate limiting. A simulated unavailable order table returns a generic 503 and recovers after restoration. The [transaction suite](backend/src/app.spec.ts) forces an audit failure and races two updates with the same version. Only one update can commit.

[Chrome tests](e2e/portal.spec.cjs) interrupt a tracking request, then successfully retry it. A separate scenario drops an advance response after the server commits. The UI blocks further changes until reload and shows a warning. History contains exactly one advance.

The performance test in npm test creates 40 synthetic open orders in a disposable database. Each authenticated endpoint receives one warm-up, 30 sequential requests and a burst of eight concurrent reads.

| Endpoint | Median | 95th percentile | Eight concurrent reads, total |
| --- | ---: | ---: | ---: |
| GET /api/orders | 12.7 ms | 38.1 ms | 46.3 ms |
| GET /api/priorities | 9.5 ms | 15.7 ms | 43.6 ms |

These are local Windows observations from one run. The test flags a p95 of at least one second or a burst lasting five seconds. The API calculates the common two-working-day horizon once per configured date and counts statuses during filtering. This benchmark covers the assignment workload. It does not predict sustained production capacity. The security checks are targeted regression tests.

## Learning and AI disclosure

### Why I chose Prisma

NestJS, Prisma, date-fns and shadcn/ui were new to me. I focused on NestJS and Prisma. Initially I was confused about what would change if I chose Prisma over TypeORM. Both could store an order in SQLite. I compared how each would describe the order, query it and make database access available to a NestJS service.

The difference clicked when I compared the starting point for each query. In the TypeORM approach I considered, I would define an entity class with decorators and inject its repository. With Prisma, I define [Order and OrderHistory](backend/prisma/schema.prisma#L8-L39) in a schema and generate a typed client. Nest injects [Db](backend/src/db.ts), which extends that client. I chose Prisma because I could trace a field from the schema to a query like [the versioned update](backend/src/orders.ts#L79-L83) and get compiler feedback when the two disagree.

**Where the types stop.** In a follow-up compiler check, Codex could select `receivedOn` but got TS2353 for `dueDate`. That was a useful distinction for PaperTrail. Staff see both dates, yet only the receipt date is stored. [The calendar](backend/src/calendar.ts) calculates the target. A misspelled stage still compiled because the schema uses a string. The [importer](backend/src/import.ts) checks stage names and the [workflow](backend/src/workflow.ts) checks which changes are legal.

### Why the duplicate check needed a different query

The question was whether three matching fields could identify one order. In a [Prisma experiment](EXPERIMENTS.md#one-customer-two-references), Codex tried `findUnique` with normalized email, service and receipt date. TypeScript rejected that filter with **TS2322** because it lacked a unique key. The same filter compiled with `findMany` and returned **PT-1007 and PT-1008**. Making those fields unique would have rejected a supplied order.

The [staff API](backend/src/orders.ts#L119-L133) counts matching groups before filtering the full list. For a single order it checks for another matching ID. That keeps the warning visible even when a filter hides the other order. Public tracking still requires a reference and email and returns no flags.

### What I decided and what AI did

I reviewed the requirements, compared technical approaches and confirmed 25 design decisions. [Three examples](#decisions-i-confirmed) show how those choices affect customers and staff. I requested the post-build experiments and the late-order explanation for customers.

Codex implemented most of the application and tests, including the late-order message, ran the checks and prepared the captioned walkthrough. Claude reviewed the code and supplied fixes for request-body errors, login timing and delivery confirmation. AI also helped with research, planning and documentation.

**A correction to the AI-generated tests.** The original tests passed in their usual order. Shuffling them with seed 217 exposed a shared database. One test could resume PT-1009 before another checked its missing hold reason. Each case now starts with a [separate SQLite database](backend/src/test-app.ts). The same shuffle passed all 29 tests in the latest run.

### What the experiments showed

Codex ran these checks at my request after the build. [Predictions, results and a repeatable exercise](EXPERIMENTS.md) are included.

- **Prisma.** Could the API return an error even after saving an order? Moving history outside the transaction produced exactly that result. Both versions returned 503 when the insert failed. Reading the order again exposed the difference. The broken version had already advanced to version 1. The submitted version stayed at 0, accepted one retry after recovery and rejected a duplicate with 409.
- **NestJS.** I wanted to separate authentication, permissions and input validation. Removing the [advance restriction](backend/src/orders.ts#L161-L173) let a viewer advance while anonymous requests still received 401. The [guard](backend/src/auth.ts#L89-L103) falls back to the class roles when a method has no override. Separately, removing the validation whitelist settings let three requests with extra fields return 200 instead of 400.
- **date-fns.** Friday, Saturday and Sunday receipts all started counting on Monday 11 January. A three-day service reached Wednesday 13 January in each case.
- **shadcn/ui.** Changing the default variant in the [local button](frontend/src/button.tsx) turned the tracking button from teal to purple. The same customer lookup succeeded both times.

**Time spent.** The first implementation and verification took approximately 45 minutes of AI-assisted session time. Later review, experiments, documentation and personal preparation were separate. I do not have a reliable total for those activities.

## Limits and next steps

This is a local assignment demo with fictional records. SQLite and in-process rate limits suit one instance. A larger deployment would need managed secrets, HTTPS, durable backups, a retention policy for quarantine data, shared rate limits and pagination. Quarantine is read-only. Matching email, service and receipt date can flag legitimate repeat orders or miss a duplicate filed on a different day. Two tabs refreshing the same session at once can sign both out. Password recovery, automated notifications, holiday calendars and multi-tab refresh coordination are outside this version. The server runs locally. The holiday exercise stays on a separate practice branch.
