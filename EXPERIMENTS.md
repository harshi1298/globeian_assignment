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
