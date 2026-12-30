# Verification report · 30 December 2026

Windows, Node 22.14.0, npm 11.2.0, native Prisma 6.19.0 with SQLite and installed Google Chrome. Codex executed these checks.

## Fresh local clone of the application

Tested submission commit `b392e6938b2a094ec9b619c6ba26f55b46de6d05` from the GitHub-linked checkout with `git clone --no-local --single-branch`. The new clone started without dependencies or configuration and finished with a clean Git status. These results cover the local changes before publication. Subsequent documentation edits are separate from the tested code.

## Commands and outcomes

| Check | Result |
| --- | --- |
| npm ci | Installed from the lockfile. npm reported deprecation notices for inflight, glob and ESLint 9. |
| npm run setup | Client generated, migration deployed, 12 orders, 11 open, 4 late, 4 at risk, 3 on track, 1 completed, 0 quarantined. |
| npm test -w backend -- --randomize --seed=217 --coverage | All 29 tests in three suites passed in shuffled order in 30.972 seconds. |
| npm run lint | ESLint passed for both source folders. |
| tsc -p backend --noEmit --noUnusedLocals --noUnusedParameters | Passed with the workspace TypeScript compiler. |
| tsc -p frontend --noEmit --noUnusedLocals --noUnusedParameters | Passed with the workspace TypeScript compiler. |
| npm run test:browser | Both workspace builds passed, then all 15 headless Chrome tests passed in 42.6 seconds. |
| node scripts/smoke.mjs | The tracking page and proxied API health check responded successfully. |
| npm run verify:dev | All 29 tests passed again, both builds completed and both servers started. The health check returned true, /track returned 200 and both references returned their own four-field tracking result. Stopped with Ctrl+C after verification. |
| npm audit | Zero known dependency vulnerabilities at the time of the check. |

Jest measured **95.75% statements, 87.23% branches, 98.66% functions and 97.04% lines** across the backend files loaded by the tests. This includes the test helper and excludes the startup and seed entry points. There is no frontend coverage percentage.

## Ranking, duplicates and sign-out

Before changing the implementation, the four focused API checks produced three failures and one pass. PT-1009 still came first, neither matching reference was flagged and the normalized-email example lacked its warning. The session revocation test passed on the existing sign-out fix. All four passed after the ranking and matching changes.

- **Queue.** [The ranking test](backend/src/app.spec.ts#L185-L214) verifies reversed input, held-only order, queue limits and the full response for each role. Resuming PT-1009 changes its position from tenth to first while it remains late.
- **Possible duplicates.** [Backend cases](backend/src/app.spec.ts#L422-L489) advance PT-1007 alone, check PT-1008 stays at version zero and verify filtering, normalization and three near misses. [Chrome](e2e/portal.spec.cjs#L380) checks warnings on both staff entries and a private customer lookup.
- **Sign-out.** [The API test](backend/src/app.spec.ts#L490) verifies cookie expiry, rejection of both access tokens after rotation and logout, failed refresh, repeat logout and a separate login that stays active. [Chrome](e2e/portal.spec.cjs#L412) simulates a network failure and confirms a successful retry, reload and Back leave staff content hidden.

## Failures and fixes

- The [audit recovery test](backend/src/app.spec.ts#L271-L297) checks the stored state after a failed history insert, a retry and a replay. The corresponding responses are 503, 200 and 409. The [experiment notes](EXPERIMENTS.md) show why the HTTP status alone was insufficient.
- Shuffling with seed 217 exposed tests inheriting changes to PT-1009. New authorization checks also found tokens still working after session changes. The fixes isolate each database and verify the session family on protected requests.
- The customer status initially omitted the passed target. [The API test](backend/src/app.spec.ts#L390-L411) and [Chrome test](e2e/portal.spec.cjs#L285-L317) cover the late notice and its removal on a subsequent on-time lookup.

## What the tests exercise

- [Business and API tests](backend/src/app.spec.ts) check all fixture deadlines, email normalization, role access, revocation, the exact top ten, duplicate changes, rollback, actor snapshots, preservation of changes on reimport and quarantine.
- [Workflow and parser tests](backend/src/workflow.spec.ts) exercise every stage/action pair, invalid holds, malformed JSON and oversized bodies.
- [Reliability tests](backend/src/reliability.spec.ts) cover empty data, failed reads, recovery, direct authorization, throttling and 40 synthetic open orders. The shuffled run measured p95 of 38.1 ms for orders and 15.7 ms for priorities over 30 samples per route. These figures are machine-specific.
- [Browser tests](e2e/portal.spec.cjs) run against a temporary database and loopback servers. They exercise mobile tracking, staff sessions, filters, hold/resume, delivery cancellation and confirmation, history, employee creation and deactivation, quarantine, dropped responses and late messaging.

## Walkthrough and limits

[PaperTrail-submission.mp4](PaperTrail-submission.mp4) contains 2,195 frames at 1920 × 1080 and 10 fps, with stereo AAC narration at 48 kHz. FFmpeg decoded both streams through 3:39.50 without errors. Screens sampled from the encoded video show the current order list, audit timeline, customer lookup, PT-1009 in tenth place, both possible duplicate warnings and the rollback test.

A separate Chrome inspection covered the list, filtered list, priorities, held detail, customer result and sign-in at 360 and 1280 pixels. None exceeded the viewport width. The automated checks do not cover screen readers, all keyboard paths, Firefox or Safari, simultaneous tab refreshes, production HTTPS or penetration testing.
