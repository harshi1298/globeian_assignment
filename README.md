# PaperTrail

On 11 January 2027, four of the eleven open orders are late. One of them, **PT-1009**, is on hold without a recorded reason. PaperTrail shows the operations team what needs attention, what they can do next and what changed. Customers can check their own service target without seeing internal notes.

**[Live demo](https://globeian-assignment.onrender.com/)** · **[Watch the narrated walkthrough (3:39)](https://cdn.jsdelivr.net/gh/harshi1298/globeian_assignment@b39865f/PaperTrail-submission.mp4)** · [MP4 file](PaperTrail-submission.mp4) · [Timed script](DEMO_SCRIPT.md) · [Part 2](#part-2) · [Learning and AI use](#learning-and-ai-disclosure) · [Test report](TEST_REPORT.md)

> **Live demo note:** Hosted on Render, so the first load after idle may take a moment to wake and the SQLite database resets on restart (re-seeding [data/orders.json](data/orders.json)). On [Track an order](https://globeian-assignment.onrender.com/track), try `PT-1003` with `mei.tanaka@example.com` (or `PT-1009` with `owen.clarke@example.com` to see the paused/late message).

## Run locally

Tested on Windows with Node.js 22.14.0 and npm 11.2.0. Use a recent Node 22 release (22.14 or newer), an internet connection for installation and free ports 3000 and 5173. Run these from the repository root in a development shell with no inherited DATABASE_URL.

```powershell
npm ci
npm run setup
npm run verify:dev
```

Wait for Nest to start, then open [PaperTrail](http://127.0.0.1:5173/). Use the numeric address shown here because the cookie origin is checked. If Windows blocks npm.ps1, use npm.cmd for the same commands.

- **Staff** — Open the generated file `backend/demo.local` privately in your editor. Choose the email and random password for ADMIN, OPERATOR or VIEWER. Keep this file out of screenshots and Git.
- **Customer** — Go to [Track an order](http://127.0.0.1:5173/track). Try the fictional pair `PT-1003` and `mei.tanaka@example.com`. The target is 12 January 2027. Change the reference to PT-1004 to see the generic mismatch. Paused orders display `support@papertrail.test`, a made-up demo contact address.
- **Stop** with Ctrl+C. After setup, `npm run dev` restarts both services. Stop them before installing packages or regenerating Prisma on Windows.

Setup generates a local secret, generates the Prisma client, deploys the committed migration, imports [the original orders](data/orders.json) and creates demo accounts. A repeat run preserves changed orders and existing passwords. Keep the credential file with its database. Regenerating it alone cannot reset passwords. The verification command runs the isolated Jest suite, type-checks and builds both workspaces, then starts the servers only on success.

### Walkthrough chapters

| Start | What to look for |
| --- | --- |
| 0:16 | Filter the queue to see why PT-1009 is late while its workflow is paused. |
| 0:55 | Advance, hold and resume PT-1003. The deadline stays fixed and all three events appear in history. |
| 1:32 | Look up PT-1009 as a customer. The status explains the missed target without sharing the hold reason. |
| 2:11 | See why PT-1009 ranks tenth, how two late-hold slots are reserved and why two similar orders keep separate references. |
| 2:55 | Follow [the version check and transaction](backend/src/orders.ts#L68-L98). [Reproduce the rollback](EXPERIMENTS.md) when an audit insert fails. |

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

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the system diagram, stack overview, [storage and consistency](docs/ARCHITECTURE.md#storage-and-consistency), [environment and security](docs/ARCHITECTURE.md#environment-and-security), and the [REST API](docs/ARCHITECTURE.md#rest-api).

## Business rules and assumptions

- The receipt date is day zero. Count Monday through Friday, including weekday public holidays. Police certificates take 10 working days, apostilles 7 and fingerprinting 3. date-fns uses UTCDate for calendar arithmetic to avoid timezone shifts.
- An undelivered order is late after its due date, at risk from today through the next two working days, otherwise on track. Holds keep the original target. Delivered orders retain their historical due date and leave the open queue. For late open orders, customers see the original service date and a sentence explaining that the target has passed. Delivered orders and orders due today do not receive that warning.
- Received → Documents checked → Submitted → Issued → Delivered. A nonterminal stage can be put on hold. Resume restores the saved stage and clears active hold details. The reference date controls stageSince, so resuming restarts the time-in-stage tie-break. Marking an order delivered asks for confirmation because stages never move backwards. Audit timestamps use the actual clock.
- PT-1003 matches after email trimming and lowercasing. PT-1006 starts counting on Monday.
- Invalid identities, services, required dates, invalid workflow states and conflicting references go to quarantine. Reimporting the same source row does not duplicate diagnostics.

### Decisions I confirmed

| Case | Choice and consequence | What I would ask operations |
| --- | --- | --- |
| PT-1006 arrived on a Saturday | Start counting on Monday, the first working day after receipt. This gives a full ten working days. | Is there a local cut-off for weekend submissions? |
| An order goes on hold | Keep counting against the original promise so a blocked order can still turn up in the Late filter. | Who follows up when the target passes during a hold? |
| PT-1007 and PT-1008 look identical apart from reference | Flag both as **Possible duplicate** for staff. Keep each reference, history and position in the queue. | What evidence would let staff merge two references safely? |
| PT-1009 has no hold reason | Preserve the gap and flag it to staff. The saved stage makes resume possible. Require a reason for every new hold so the gap cannot recur through the API. | Who should verify that the blocker has cleared? |
| PT-1011 is needed before its service target | Use 14 January to rank it and 22 January to judge lateness. This gives staff an earlier reminder without misreporting a missed promise. | Is the customer's date a firm commitment or a preference? |

## Part 2

Start with open orders. Put those that can move forward ahead of held ones so operators can act on the list immediately. Reserve up to two slots for held orders that are late, while always leaving at least one slot for movable work. Within each group, use the earlier of the service target and the customer’s needed-by date. Break ties by earlier service target, then longer time in the current stage, then reference. Show ten orders with a reason and next action.

On the original dataset, PT-1009 is the only late hold, so it takes one reserved slot and ranks tenth behind the nine unblocked orders. Resuming it returns it to first place. PT-1007 and PT-1008 occupy two slots because two legitimate requests can look alike.

The new failure case is a third late hold: even after reserving two slots, it is still pushed out of the top ten when eight or more movable orders are open. I would ask the operations lead how many late holds staff can follow up daily and whether overdue holds need a separate queue.

## Verification

| Command | Observed result on Windows |
| --- | --- |
| npm test | 31 Jest and Supertest tests in three suites, including the full stage/action matrix, fixture dates, calendar boundaries, privacy, RBAC, replay, employee lifecycle, invalid actions, ties, reserved late-hold slots, tracking normalization, rollback and simultaneous writes. |
| npm run test:browser | 15 Chrome flows covering duplicate warnings, sign-out recovery, mobile filters, keyboard access, delivery confirmation, privacy, retries, version conflicts and lost responses. Requires installed Google Chrome and free port 5188. |
| npm run lint | Passed |
| npm run build | Both TypeScript workspaces and the Vite bundle passed. Bundler warnings about ignored third-party use-client directives are nonfatal. |
| npm audit | Zero reported vulnerabilities at verification. Root overrides pin patched deepmerge-ts and effect versions for Prisma configuration. |

[Verification details and timings](TEST_REPORT.md) cover the original fixture, shuffled tests, isolated databases, concurrent updates, network failures and a 40-order workload. Both suites use disposable SQLite databases. The browser suite uses installed Chrome, a temporary API port and generated passwords.

## Learning and AI disclosure

I spent approximately **7 hours** on PaperTrail.

### How I chose what to prioritize

I reviewed the requirements, compared technical approaches and confirmed 25 design decisions. PT-1009 illustrates one of them. It has missed its deadline, but an operator cannot advance it until someone clears the hold. I kept it in the Late filter and later updated ranking to reserve up to two slots for late holds while always leaving at least one for movable work. That still leaves a [question for operations](#decisions-i-confirmed): what should happen when a third late hold falls out of the top ten?

I recorded the narration for the walkthrough. The code I chose to explain is [Orders.change](backend/src/orders.ts#L61-L98). The version check prevents two operators from advancing the same version. The transaction solves a different problem. If saving history fails, the stage must stay where it was. In [the rollback experiment](EXPERIMENTS.md), both implementations returned 503. Only reading the order again showed that moving history outside the transaction had left the order one stage ahead.

### Learning NestJS and Prisma

NestJS, Prisma, date-fns and shadcn/ui were new to me. I was initially unsure how choosing Prisma over TypeORM would change the way I model and query an order. I compared their schema definitions, query syntax and NestJS integration. In the TypeORM approach I considered, a class describes the entity and Nest injects a repository. I chose Prisma because it generates a typed client from the [schema](backend/prisma/schema.prisma#L8-L39). I could follow the `version` field from that schema through the [database service Nest injects](backend/src/db.ts) to the [update that prevents a second advance](backend/src/orders.ts#L79-L83).

**What confused me.** After the build, I removed `exports: [Db]` from [the database module](backend/src/db.ts) and left `@Global()` in place. I expected startup to fail, and it did: `Nest can't resolve dependencies of the StaffGuard (?, JwtService, Reflector)`. The message was the confusing part. The `?` marks the constructor argument Nest could not resolve, which is `Db` at index 0. It suggested importing the module containing `Db` into `AuthModule`, although `Database` is global and had already initialized. That import alone would not help, because a module only shares what it exports. `@Global()` saves repeating `imports`; it does not replace `exports`.

The generated types rejected a query for `dueDate`, which [the calendar](backend/src/calendar.ts) computes at read time. They accepted a misspelled stage because it is stored as a string. That is why [import validation](backend/src/import.ts) and [workflow checks](backend/src/workflow.ts) still matter.

**How I learned them.** I learned NestJS and Prisma by tracing small, real slices of this app and breaking one assumption at a time rather than reading docs end to end. Removing `exports: [Db]` showed how Nest module scoping interacts with `@Global()`, and running strict `tsc` checks against sample Prisma queries showed which mistakes the generated client catches versus what still needs runtime checks.

### Why I kept both orders

PT-1007 and PT-1008 have the same email, service and receipt date. I chose to flag both for staff review and keep their references and histories separate. Merging them could lose a real application.

The [TypeScript check](EXPERIMENTS.md#one-customer-two-references) illustrates why that choice matters. Passing those three fields to `findUnique` produced **TS2322** because the schema only guarantees uniqueness for an ID or reference. The same filter worked with `findMany` and returned both orders. Adding a unique constraint to silence the error would have prevented importing the second order. The [staff list](backend/src/orders.ts#L119-L133) checks for matches before applying filters, so the warning stays visible even if the other order is hidden.

### How I used AI

I chose the stack and decided how to handle ambiguous orders. I used ChatGPT and Claude for research and planning. Codex helped write substantial portions of the code and tests, edit the documentation and prepare the video. It also ran the automated checks and [post-build experiments](EXPERIMENTS.md), including the TypeScript comparison above. Claude helped review and fix request parsing, login timing and delivery confirmation.

I checked the requirements and design choices, including how to treat missing hold reasons and distinct references. The automated checks exposed a mistake in the AI-generated tests. Several cases shared a database, so one could resume PT-1009 before another checked its missing reason. Each test now gets [its own SQLite database](backend/src/test-app.ts). Repeating the same shuffle with seed 217 passed all 30 tests; a 31st test now covers padded, mixed-case tracking lookups.

## Limits and next steps

This is a local assignment demo with fictional records. SQLite and in-process rate limits suit one instance. A larger deployment would need managed secrets, HTTPS, durable backups, a retention policy for quarantine data, shared rate limits and pagination. Quarantine is read-only. Matching email, service and receipt date can flag legitimate repeat orders or miss a duplicate filed on a different day. Two tabs refreshing the same session at once can sign both out. Password recovery, automated notifications, holiday calendars and multi-tab refresh coordination are outside this version. My next step would be to test a daily follow-up slot for held orders with the operations lead.
