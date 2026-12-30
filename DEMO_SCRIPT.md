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
The client submits its last seen version. The API takes the employee identity from the session. Inside the transaction it reads the record, checks the version and asks the transition function whether the action is allowed. The actual write matches both ID and version and increments the version. If two people start from the same screen, only one change can commit. The second person must review the updated order. The history insert is part of that same transaction. The test forces it to fail. With the history write outside the transaction, a failure can leave a changed order without an audit event. Keeping both writes together makes either outcome consistent. That is why the two writes share a transaction.
