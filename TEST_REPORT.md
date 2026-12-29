# Test report (30 December 2026)

## Environment, read this first
Linux, Node 22.24.0, npm 10.9.9, Chromium 159. The sandbox could not download Prisma's native engines. Tests ran in a throwaway copy using **Prisma 6.19.0's WASM query compiler with the better-sqlite3 driver adapter**. Those changes are not in the repository. Schema, queries and application code are the same, but **rerun `npm test` and `npm run test:browser` on your own machine before submitting**.

`npm run setup` could not run here (`prisma generate` / `migrate deploy` need the native engines). The migration SQL was applied directly and `src/seed.ts` was run.

## Results

| Command | Before fixes | After fixes |
|---|---|---|
| `npm ci` | succeeded, 0 vulnerabilities | lockfile unchanged |
| `npm test` | 21/21 | 24/24, 3 suites |
| Browser suite (`playwright test` with a local Chromium path) | 7/7 | 8/8 |
| `npm run lint` | passed (apart from the harness's own `require`) | same |
| `npm run build` | passed; third-party "use client" warnings | same |
| `npm audit` | 0 vulnerabilities | not changed by the fixes |

Coverage was not measured.

## Added tests
- Every stage × action pair in the transition function.
- API rejects holding a delivered order (409) and a blank or missing reason (400), with no write.
- Malformed JSON gives 400 and an oversized body 413.
- Browser: dismissing the delivery confirmation changes nothing; accepting delivers.

## Manual probes
Oversized body (503 before, 413 after), login timing (about 4 ms vs 340 ms before; 332–390 ms for both after), ten concurrent advances, mutual admin deactivation, late-order customer response, calendar brute force, seed twice.

## Not tested
Windows after these fixes, native Prisma engine, the three setup commands from a fresh clone after these fixes, Firefox/Safari, screen reader or full keyboard pass, two-tab refresh, deployment over HTTPS, login timing in CI.
