# PaperTrail · Four-minute walkthrough

**0:00–0:25 · Dashboard**  
PaperTrail replaces the spreadsheet view with a daily work list. On the assignment date, 12 orders have been received and 11 remain open. Four are already late. Four more need attention within the next two working days. I want the team to see those risks before a customer has to ask.

**0:25–1:10 · Filter for PT-1009**  
Start with On hold. Two orders appear and the global counters stay the same. Add Late and only PT-1009 remains. A police certificate has a ten-working-day target. Day one is the weekday after receipt. Public holidays count, so 23 December leads to 6 January. The customer needs it by 20 January, but that does not extend the service promise. The original spreadsheet gives no hold reason. The safest choice is to show staff that it is missing. We can still resume because we know the previous stage.

**1:10–1:55 · Operator actions**  
Open PT-1003. The server decides which stage follows Received. After checking the documents, put it on hold with a reason. The service deadline stays on 12 January. Resume returns to Documents checked. The history shows all three actions, including the reason after the active hold has cleared. The date used for the business rules is configurable. The audit timestamp comes from the actual clock. A viewer can inspect this timeline but cannot write to it, even with a direct API request.

**1:55–2:25 · Customer lookup**  
The lookup requires a matching reference and email. A customer sees the service, status and target. For PT-1009 the status explains that the target has passed. We do not share internal reasons, staff names or history. A mismatched pair clears the result and gives the same response whether the reference exists or not.

**2:25–3:00 · Priorities**  
The team has time for ten orders. Rank open work by the earlier of the service target and needed-by date. Break ties by service deadline, time in the current stage and reference. PT-1011 is needed on 14 January even though its target is 22 January. It is on track but deserves earlier attention. A blocked order might take a slot when there is nothing useful to do. Ask staff how they identify actionable blockers.

**3:00–4:00 · Orders.change**  
Imagine two operators both see version zero and click Advance. The server knows who each operator is from their session. It checks the version they saw and asks the workflow which move is legal. The database update also checks the version. Only one operator can advance the order. The other gets a conflict and needs to review the new state.

Now suppose the winning update runs, but the history insert fails. That is the part worth testing. Moving history outside the transaction still produced an error response, so checking the response alone would miss the bug. Reading the order again showed version one with no matching event. With both writes together, the same failure leaves version zero. An operator can refresh and try again after recovery.
