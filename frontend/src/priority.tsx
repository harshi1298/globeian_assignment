import { Link } from "react-router-dom";
import { Badge, date, label, Order, useRead, Wait } from "./order-view";
import { Card } from "./card";
type PickOrder = Order & {
  effectiveUrgencyDate: string;
  reason: string;
  suggestion: string;
};
export function Priorities() {
  const { data, error } = useRead<PickOrder[]>("/priorities");
  return (
    <>
      <small>Daily briefing</small>
      <h1>Top priorities</h1>
      <p>
        Earlier customer or service deadlines come first. Check whether each
        suggested action is possible before starting.
      </p>
      <div className="grid gap-3 mt-6">
        {!data ? (
          <Wait error={error} />
        ) : !data.length ? (
          <p>No open orders.</p>
        ) : (
          data.map((o, i) => (
            <Card key={o.reference} className="gap-2">
              <div className="row">
                <small>#{i + 1}</small>
                <Link to={"/operations/orders/" + o.reference}>
                  {o.reference} · {label(o.service)}
                </Link>
                {label(o.stage)}
                <Badge risk={o.risk} />
              </div>
              <h2>{o.suggestion}</h2>
              <p>
                {o.reason} · {date(o.effectiveUrgencyDate)}{" "}
                {o.dataQualityFlags.join(" ")}
              </p>
              <div>
                Service due {date(o.dueDate)} · Needed by {date(o.neededBy)} ·
                In stage since {date(o.stageSince)}
              </div>
            </Card>
          ))
        )}
      </div>
    </>
  );
}
