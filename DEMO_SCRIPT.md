# PaperTrail · Walkthrough guide

[Watch the narrated demo](PaperTrail-submission.mp4) · 3 minutes 39 seconds

These notes follow the recording. Chapter times are rounded to the nearest second.

## 0:00–0:16 · Dashboard

PaperTrail turns the spreadsheet into a clear daily work list. On the assignment date, 12 orders came in and 11 are still open. Four are late, and four more are due in the next two working days. The goal is to spot risky orders before a customer asks.

## 0:16–0:55 · Filter for PT-1009

Start by clicking On hold. Two orders show up, and the top counts stay the same. Add the Late filter, and only PT-1009 is left. A police certificate takes ten working days. Day one is the next working day after we get it. Weekday holidays still count, so 23 December leads to 6 January. The customer needs it by 20 January, but that does not change our due date. The original file had no hold reason, so we warn staff it is missing. We can still resume it because the previous stage is saved.

## 0:55–1:32 · Operator actions

Now open PT-1003. The server decides the next step after Received. Check the documents, then put the order on hold with a reason. Notice the due date stays on 12 January. Click Resume to go back to Documents checked. The history saves all three steps, including the hold reason even after the hold is cleared. The business date comes from config, while event timestamps use the real clock. A viewer can read this history, but cannot change it—even through a direct API call.

## 1:32–2:11 · Customer lookup

Customers enter their reference and email to track an order. Extra spaces and capital letters do not matter. They only see the service, status, and target date. For PT-1009, the message says the target date has passed and shows `support@papertrail.test` as a demo support email for paused orders. Internal notes, staff names, and history stay hidden. If the reference and email do not match, the result clears and shows the same message whether the reference exists or not.

## 2:11–2:55 · Priorities

Nine open orders can move forward, so they come first. Inside each group, the earlier date—either the customer date or our due date—comes first. PT-1009 is late and on hold, so it sits in tenth place. Up to two of the ten spots are reserved for late held orders, while always keeping at least one spot for work that can move forward. That keeps PT-1009 visible even if more open orders come in, though a third late hold would still be left out. PT-1007 and PT-1008 both say “Possible duplicate.” They share an email, service, and received date, so we flag them for staff instead of merging them and risking a lost order.

## 2:55–3:39 · Orders.change

Suppose two operators both see version zero and click Advance at the same time. The server knows who each person is from their login. It checks the version they saw and checks if the move is allowed. The database update also checks that version. Only one operator wins. The other gets a conflict error and needs to refresh and check the order.

Now suppose the order update works, but saving the history entry fails. When we tested putting history outside the transaction, the server still returned an error—so checking only the status code missed the bug. Reading the order back showed version one with no history entry. Putting both writes in one transaction leaves the order at version zero, so staff can safely refresh and try again.
