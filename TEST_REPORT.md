# Verification report · 30 December 2026

Windows, Node 22.14.0, npm 11.2.0, native Prisma 6.19.0 with SQLite and installed Google Chrome. Codex executed these checks. The earlier Claude review used Linux with a substitute Prisma engine. Its results are separate from the results below.

## Commands and outcomes

| Check | Result |
| --- | --- |
| npm ci | Installed from the lockfile. npm reported deprecation notices for inflight, glob and ESLint 9. |
| npm run setup | Client generated, migration deployed, 12 orders, 11 open, 4 late, 4 at risk, 3 on track, 1 completed, 0 quarantined. |
| npm test -w backend -- --randomize --seed=217 --coverage | All 26 tests in three suites passed in shuffled order. |
| npm run lint | ESLint passed for both source folders. |
| tsc -p backend --noEmit --noUnusedLocals --noUnusedParameters | Passed with the workspace TypeScript compiler. |
| tsc -p frontend --noEmit --noUnusedLocals --noUnusedParameters | Passed with the workspace TypeScript compiler. |
| npm run test:browser | Both workspace builds passed, then all 13 headless Chrome tests passed in the final UI run. Vite ignored third-party use-client directives. The runner also reported a nonfatal colour environment warning. |
| npm audit | Zero known dependency vulnerabilities at the time of the check. |

Jest measured **95.80% statements, 87.84% branches, 98.57% functions and 96.92% lines** across the backend files loaded by the tests. This includes the test helper and excludes the startup and seed entry points. There is no frontend coverage percentage.

## Failures and corrective evidence

- [Audit recovery](backend/src/app.spec.ts#L259-L285) now checks the stage, version and event count after a failed insert, a successful retry and a replay. The sequence was 503, 200, 409. The [three focused tests](EXPERIMENTS.md) passed after enabling local loopback connections. Lint and all 26 tests then passed with seed 217. This extends an existing test. The subsequent interface work also exercised conflict and recovery paths in Chrome.
- A [compile-only check](EXPERIMENTS.md#checking-generated-prisma-types) verified which errors Prisma's generated types detect. It is separate from the Jest count.

- The initial baseline passed 19 Jest and seven Chrome tests. After adding logout and promotion checks and shuffling with seed 217, four tests failed. Retired credentials were accepted twice. Two fixture checks observed a previous test’s edits. Checking the session family and creating a fresh SQLite database for every Jest case fixed all four failures.
- After applying the review changes, a missing local Jest executable prevented startup. Reinstalling from the lockfile resolved it. The intermediate result was 24 Jest tests and eight Chrome tests.
- The new late-status assertion initially received false for PT-1009. The fix uses the existing risk calculation. The Chrome test verifies that a subsequent on-time lookup clears the notice. The final import test checks that accepted references fit the public lookup contract.
- The [post-build experiments](EXPERIMENTS.md) intentionally caused failures in a detached worktree. All temporary changes were restored. The calendar practice branch was tested separately and is excluded from this submission.

## What the tests exercise

- [Business and API tests](backend/src/app.spec.ts) check all fixture deadlines, email normalization, role access, revocation, the exact top ten, duplicate changes, rollback, actor snapshots, preservation of changes on reimport and quarantine.
- [Workflow and parser tests](backend/src/workflow.spec.ts) exercise every stage/action pair, invalid holds, malformed JSON and oversized bodies.
- [Reliability tests](backend/src/reliability.spec.ts) cover empty data, failed reads, recovery, direct authorization, throttling and 40 synthetic open orders. The shuffled run measured p95 of 13.0 ms for orders and 11.9 ms for priorities over 30 samples per route. These figures are machine-specific.
- [Browser tests](e2e/portal.spec.cjs) run against a temporary database and loopback servers. They exercise mobile tracking, staff sessions, filters, hold/resume, delivery cancellation and confirmation, history, employee creation and deactivation, quarantine, dropped responses and late messaging.

## UI verification

Each phase passed npm run lint and npm run test:browser, which runs npm run build for both workspaces before Playwright. The successive browser totals were 10, 11, 11, 11 and 13. The final run passed all 13 in 17.2 seconds. The conflict test simulates an HTTP 409. The lost-response test lets the server commit, drops its reply and verifies a single event after reload.

A separate local Chrome inspection covered the order list, filtered list, priorities, held detail, customer result and sign-in at 360 and 1280 pixels. None exceeded the viewport width. The captioned demo records the earlier interface.

## Inspection and limits

Reviewed schema constraints, API field selection, the request path, history transaction and all 23 captured views of the new silent walkthrough. The MP4 decoded for 240 seconds. Browser interactions were automated. No independent applicant walkthrough, screen-reader audit, full keyboard traversal, Firefox/Safari run, multi-tab stress test, production HTTPS deployment or penetration test is claimed.

