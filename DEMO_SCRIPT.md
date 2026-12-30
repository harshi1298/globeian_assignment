# PaperTrail · Walkthrough guide

[Watch the narrated demo](PaperTrail-submission.mp4) · 3 minutes 40 seconds

These notes follow the recording. Chapter times are rounded to the nearest second.

## 0:00–0:21 · Dashboard

PaperTrail replaces the spreadsheet view with a daily work list. On the assignment date, 12 orders have been received and 11 remain open. Four are already late. Four more need attention within the next two working days. I want the team to see those risks before a customer has to ask.

## 0:21–1:02 · Filter for PT-1009

Start with On hold. Two orders appear and the global counters stay the same. Add Late and only PT-1009 remains. A police certificate has a ten-working-day target. Day one is the first working day after receipt. Public holidays count, so 23 December leads to 6 January. The customer needs it by 20 January, but that does not extend the service promise. The original spreadsheet gives no hold reason. The safest choice is to show staff that it is missing. We can still resume because we know the previous stage.

## 1:02–1:42 · Operator actions

Open PT-1003. The server decides which stage follows Received. After checking the documents, put it on hold with a reason. The service deadline stays on 12 January. Resume returns to Documents checked. The history shows all three actions, including the reason after the active hold has cleared. The date used for the business rules is configurable. The audit timestamp comes from the actual clock. A viewer can inspect this timeline but cannot write to it, even with a direct API request.

## 1:42–2:09 · Customer lookup

The lookup requires a matching reference and email. A customer sees the service, status and target. For PT-1009 the status explains that the target has passed. We do not share internal reasons, staff names or history. A mismatched pair clears the result and gives the same response whether the reference exists or not.

## 2:09–2:46 · Priorities

There are nine open orders we can move forward, so they come first. Within each group, the earlier customer or service date wins. PT-1009 is still late. Its hold puts it tenth. With ten unblocked orders it could disappear from this list, even if a call would resolve it. PT-1007 and PT-1008 both say “Possible duplicate.” A shared email, service and receipt date justify checking, but merging could lose a real order.

> *Post-recording update:* Ranking was later changed to reserve up to two top-ten slots for late holds (always keeping at least one slot for movable work), so only a third late hold falls out of the list. Paused tracking replies also now show the demo address `support@papertrail.test`.

## 2:46–3:40 · Orders.change

Imagine two operators both see version zero and click Advance. The server knows who each operator is from their session. It checks the version they saw and asks the workflow which move is legal. The database update also checks the version. Only one operator can advance the order. The other gets a conflict and needs to review the new state.

Now suppose the winning update runs, but the history insert fails. That is the part worth testing. Moving history outside the transaction still produced an error response, so checking the response alone would miss the bug. Reading the order again showed version one with no matching event. With both writes together, the same failure leaves version zero. An operator can refresh and try again after recovery.
