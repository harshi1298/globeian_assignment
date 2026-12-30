# Verification report · 30 December 2026

The checks ran on Windows with Node.js 22.14.0, npm 11.2.0, the native Prisma 6.19.0 engine, SQLite and Google Chrome.

## Fresh local clone of the application

A fresh local clone of the GitHub-linked checkout started at `56f4b3c` with no dependencies or configuration. The three README commands ran there in order. The first browser run passed 14 of 15 cases. The clone then fast-forwarded locally to `54bef71` for a test-only fix and the full browser rerun. The updated smoke script was checked separately in the same clone. No application source or fixture changed during verification.

## Commands and outcomes

| Check | Result |
| --- | --- |
| npm ci | Installed from the lockfile. npm reported deprecation notices for inflight, glob and ESLint 9. |
| npm run setup | Client generated, migration deployed, 12 orders, 11 open, 4 late, 4 at risk, 3 on track, 1 completed, 0 quarantined. |
| npm test -w backend -- --randomize --seed=217 --coverage | All 29 tests in three suites passed in shuffled order in 28.666 seconds. |
| npm run lint | ESLint passed for both source folders. |
| tsc -p backend --noEmit --noUnusedLocals --noUnusedParameters | Passed with the workspace TypeScript compiler. |
| tsc -p frontend --noEmit --noUnusedLocals --noUnusedParameters | Passed with the workspace TypeScript compiler. |
| npm run test:browser | Both workspace builds passed, then all 15 headless Chrome tests passed in 29.0 seconds. The corrected duplicate case also passed three separate repeats. |
| node scripts/smoke.mjs | The tracking page and proxied API health check responded successfully. |
| npm run verify:dev | All 29 tests passed in 15.116 seconds, both builds completed and both servers started. The health check returned true, /track returned 200 and PT-1007, PT-1008 and PT-1009 each returned their own four-field tracking result. Stopped with Ctrl+C after verification. |
| npm audit | Zero known dependency vulnerabilities at the time of the check. |

Jest measured **95.75% statements, 87.23% branches, 98.66% functions and 97.04% lines** across the backend files loaded by the tests. This includes the test helper and excludes the startup and seed entry points. There is no frontend coverage percentage.

## Ranking, duplicates and sign-out

Before changing the implementation, the four focused API checks produced three failures and one pass. PT-1009 still came first, neither matching reference was flagged and the normalized-email example lacked its warning. The session revocation test passed on the existing sign-out fix. All four passed after the ranking and matching changes.

- **Queue.** [The ranking test](backend/src/app.spec.ts#L185-L214) verifies reversed input, held-only order, queue limits and the full response for each role. Resuming PT-1009 changes its position from tenth to first while it remains late.
- **Possible duplicates.** [Backend cases](backend/src/app.spec.ts#L422-L489) advance PT-1007 alone, check PT-1008 stays at version zero and verify filtering, normalization and three near misses. [Chrome](e2e/portal.spec.cjs#L380) checks warnings on both staff entries and a private customer lookup.
- **Sign-out.** [The API test](backend/src/app.spec.ts#L490) verifies cookie expiry, rejection of both access tokens after rotation and logout, failed refresh, repeat logout and a separate login that stays active. [Chrome](e2e/portal.spec.cjs#L414) simulates a network failure and confirms a successful retry, reload and Back leave staff content hidden.

## Failures and fixes

- In the first browser run, the duplicate test expected a single warning before the list had finished navigating. Playwright found two. The test now waits for each selected reference on its detail page before checking the warning. It still requires both list entries, both priority links and a private tracking result.
- The original smoke check sent requests through Vite before Nest started listening. It recovered, but printed connection errors. The revised check polls Nest directly before checking the proxy and tracking page. The rerun passed without connection errors.
- The [audit recovery test](backend/src/app.spec.ts#L271-L297) checks the stored state after a failed history insert, a retry and a replay. The corresponding responses are 503, 200 and 409. The [experiment notes](EXPERIMENTS.md) show why the HTTP status alone was insufficient.
- Shuffling with seed 217 exposed tests inheriting changes to PT-1009. New authorization checks also found tokens still working after session changes. The fixes isolate each database and verify the session family on protected requests.
- The customer status initially omitted the passed target. [The API test](backend/src/app.spec.ts#L390-L411) and [Chrome test](e2e/portal.spec.cjs#L285-L317) cover the late notice and its removal on a subsequent on-time lookup.

## What the tests exercise

- [Business and API tests](backend/src/app.spec.ts) check all fixture deadlines, email normalization, role access, revocation, the exact top ten, duplicate changes, rollback, actor snapshots, preservation of changes on reimport and quarantine.
- [Workflow and parser tests](backend/src/workflow.spec.ts) exercise every stage/action pair, invalid holds, malformed JSON and oversized bodies.
- [Reliability tests](backend/src/reliability.spec.ts) cover empty data, failed reads, recovery, direct authorization, throttling and 40 synthetic open orders. The shuffled run measured p95 of 16.3 ms for orders and 25.0 ms for priorities over 30 samples per route. These figures are machine-specific.
- [Browser tests](e2e/portal.spec.cjs) run against a temporary database and loopback servers. They exercise mobile tracking, staff sessions, filters, hold/resume, delivery cancellation and confirmation, history, employee creation and deactivation, quarantine, dropped responses and late messaging.

## Walkthrough and limits

[PaperTrail-submission.mp4](PaperTrail-submission.mp4) contains 2,195 frames at 1920 × 1080 and 10 fps, with stereo AAC narration at 48 kHz. FFmpeg decoded both streams through 3:39.50 without errors. Screens sampled from the encoded video show the current order list, audit timeline, customer lookup, PT-1009 in tenth place, both possible duplicate warnings and the rollback test.

A separate Chrome inspection covered the list, filtered list, priorities, held detail, customer result and sign-in at 360 and 1280 pixels. None exceeded the viewport width. The automated checks do not cover screen readers, all keyboard paths, Firefox or Safari, simultaneous tab refreshes, production HTTPS or penetration testing.

## Post-verification updates

After the fresh-clone run above, the following changes were made and re-verified on Windows:

- **Reserved late-hold slots.** [rank()](backend/src/priority.ts#L13-L57) reserves up to two slots for `ON_HOLD` orders with `risk === "LATE"`, always leaving at least one slot for movable work. [The added test](backend/src/app.spec.ts#L511-L558) covers 10 movable orders with 3 late holds (top 8 movable + 2 late holds; third late hold left out), `limit = 1`, `limit = 2`, and all-held inputs.
- **Customer support contact.** [Tracking](backend/src/tracking.ts#L30) includes the made-up demo address `support@papertrail.test` for paused orders.
- **Tracking normalization test.** [Added test](backend/src/app.spec.ts#L560-L565) verifies `/api/tracking` accepts a padded, mixed-case reference and email (catching removed normalization).
- **Updated video narration.** [PaperTrail-submission.mp4](PaperTrail-submission.mp4) (`2,192` frames, `3:39.29`, `1920×1080`, `10 fps`, `AAC 48 kHz stereo`) was resynchronized to the new narration covering the reserved late-hold slots and `support@papertrail.test`.
- **Documentation split.** Architecture, storage, environment/security, and REST API reference moved to [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- **Updated checks:**
  - `npm test`: **31/31** tests in 3 suites passed (`21.977 s`). Prior shuffled run (`--randomize --seed=217`) passed **30/30** tests in `15.094 s`.
  - `npm run lint` and `npm run build`: both passed (Vite printed the same nonfatal third-party `"use client"` warnings).
  - `npm run test:browser`: both workspace builds and all **15/15** headless Chrome tests passed in `33.7 s` (prior to the test-only addition and copy edit).
