# Post-build experiments

I asked Codex to test five assumptions after the build. Codex ran the isolated experiments and the follow-up Prisma compiler and database checks. The Git history records the [predictions](https://github.com/harshi1298/globeian_assignment/commit/1ecb49f) and [outcomes](https://github.com/harshi1298/globeian_assignment/commit/c925b0d).

## Try it · Can the operator retry?

PT-1001 is **Submitted** at version **0**. An operator tries to advance it. The order update succeeds inside a transaction, then the database rejects the history entry. Predict the stored stage, version and number of events. What should happen if the operator refreshes, retries after the fault clears, then resends that same request?

After the standard setup, run these three tests from the repository root. Each case uses a [temporary SQLite database](backend/src/test-app.ts).

```powershell
npm.cmd test -w backend -- -t "failed audit insert|concurrent advance|guarded transitions"
```

<details>
<summary>Compare your prediction with the three passing tests</summary>

The [rollback test](backend/src/app.spec.ts#L271-L297) creates a SQLite trigger that rejects the history insert. It reads the order through the API, removes the trigger and tries the original request twice.

| Request for PT-1001 | HTTP response | Stored stage | Version | Events |
| --- | --- | --- | ---: | ---: |
| Advance with version 0 while the trigger rejects inserts | 503 | Submitted | 0 | 0 |
| Advance with version 0 after recovery | 200 | Issued | 1 | 1 |
| Repeat the same version 0 request | 409 | Issued | 1 | 1 |

The [transaction](backend/src/orders.ts#L68-L98) covers the update and the history insert. In E3, moving the insert outside the transaction still produced **503**. The next assertion failed with **Expected 0, received 1**. A test that checked only the HTTP status would have passed in both versions.

The [concurrency test](backend/src/app.spec.ts#L346-L353) sends two advances for PT-1006 together. Only one succeeds. The [role test](backend/src/app.spec.ts#L237-L246) shows that a viewer with the correct version still gets 403. The transaction controls which writes commit together, the version decides whether a request is current, and the guard decides who may make it.

</details>

**What if the browser loses the reply?** The [Chrome scenario](e2e/portal.spec.cjs#L237) lets the server commit before dropping the response. A retry using the next version could accidentally advance a second stage. PaperTrail asks staff to reload and check history first. The same advice applies whenever the result is uncertain.

## Predictions

| Experiment | Temporary change | Prediction |
| --- | --- | --- |
| E1 · Nest validation | Remove whitelist and forbidNonWhitelisted from the pipe | A valid request with extra fields will reach the handler. Decorators still validate known fields. |
| E2 · Nest authorization | Remove the method role restriction from advance | The viewer check will fail. The class guard will still reject anonymous callers. |
| E3 · Prisma | Write history only after the transaction commits | A failing audit insert will leave the order at version 1 despite an error response. |
| E4 · date-fns | Use Friday 8, Saturday 9 and Sunday 10 January as receipt dates | The first counted day will be Monday 11 January in all three cases. |
| E5 · shadcn/ui | Change only the default button background | Chrome will render the new colour on the tracking button and the lookup should still work. |

Use an isolated working tree, restore each edited source before the next experiment and keep the original weekday rules on main.

## Observed results on Windows

The unmodified reviewed build passed 24 Jest tests and eight Chrome flows. Each experiment ran alone in a detached worktree. E1 through E4 used npm test. E5 used the installed Chrome runner. Each edited source was restored with git restore and the lab tree was clean afterward.

| Experiment | Result | Interpretation |
| --- | --- | --- |
| E1 | 21 passed, 3 failed. Requests expected to return 400 instead returned 200. | The whitelist restricts accepted DTO properties. The forbid option reports extra fields instead of silently stripping them. Accepting an extra actor field does not itself change the server-derived actor. |
| E2 | 23 passed, 1 failed. Viewer advance returned 200 instead of 403. Anonymous advance still returned 401. | The class allows every signed-in staff role. The method narrows the allowed list to operators and admins. |
| E3 | 23 passed, 1 failed. The forced history insert failure left version 1 where the test required 0. | A database error after commit cannot roll the stage back. The production transaction includes both writes. |
| E4 | 27 passed including three temporary cases. All three receipts yielded 11 January for day one and 13 January for day three. | The receipt date is excluded. Business days skip weekends even if the receipt falls on a weekend. |
| E5 | Computed background changed from rgb(0, 102, 92) to rgb(124, 58, 237). The same PT-1003 lookup passed both times. | The component variant lives in frontend/src/button.tsx. Changing that local style left the API result alone. |

The intentional failures above are measurement evidence. No weakened control is part of the submitted application.

## Checking generated Prisma types

The workspace TypeScript compiler checked these four calls against the generated Prisma client in strict mode. The checks ran in memory without emitting JavaScript or querying SQLite.

```ts
import type { PrismaClient } from "@prisma/client";
declare const db: PrismaClient;
db.order.findMany({ select: { receivedOn: true } }); // Compiles
db.order.findMany({ select: { dueDate: true } });    // TS2353
db.order.findMany({ where: { stage: "TYPO" } });    // Compiles
db.order.findMany({ where: { version: "1" } });     // TS2322
```

The [schema](backend/prisma/schema.prisma#L8-L25) defines `receivedOn` and an integer `version`. It has no `dueDate` column. The [calendar view](backend/src/calendar.ts) adds that field for the API. A stage is stored as a string, so the compiler accepts any spelling. [The importer](backend/src/import.ts) checks the list of valid names. Changing the stage type to a closed set in the schema would make the allowed names available to generated queries. The workflow would still need to decide whether the next stage is reachable from the current one.

## One customer, two references

**My decision.** I kept PT-1007 and PT-1008 separate and asked for a staff warning on both. Matching email, service and receipt date gives staff a reason to check the records. It does not establish that the second application was a mistake.

**Question.** How does the generated Prisma client handle the same filter in a unique lookup and a list query? The compiler checked these calls separately in strict mode.

```ts
import type { PrismaClient } from "@prisma/client";

declare const db: PrismaClient;
declare const where: { email: string; service: string; receivedOn: string };

db.order.findUnique({ where, select: { reference: true } });
db.order.findMany({ where, select: { reference: true } });
```

**Result.** TypeScript reported **TS2322** for `findUnique`. The filter lacked an ID or reference, the two unique keys in the [schema](backend/prisma/schema.prisma#L8-L25). The `findMany` call compiled. A separate read-only query using PT-1007’s three matching fields returned `PT-1007, PT-1008`.

**Reproduce TS2322.** After setup, save the snippet above as `.verify/lookup.ts` in the repository. From the repository root, run the following command. It checks the types without executing a database query.

```powershell
npx tsc --strict --noEmit --skipLibCheck --target ES2022 --module commonjs .verify/lookup.ts
```

Expect one error on the `findUnique` line. Comment out that line and rerun the command. The remaining `findMany` call should compile. The temporary file is ignored by Git.

**How the app uses that distinction.** The list counts matching groups before filtering. The detail page only needs to know whether another row exists, so its query uses `findFirst` and excludes the current ID.

**Repeat the behavior check.** After setup, run `npm.cmd test -w backend -- -t "possible duplicates|duplicate detection"` from the root. Predict whether the warning survives when only PT-1007 advances and the filter shows received orders. PT-1008 should still be flagged because the match uses receipt details, independent of the current stage. Each test uses disposable data.
