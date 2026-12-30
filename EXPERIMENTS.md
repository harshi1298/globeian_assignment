# Post-build experiments

Codex recorded these predictions after the first implementation and before running the five changes. The candidate can repeat them and compare observations. These are assisted checks, not evidence of unaided authorship.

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
