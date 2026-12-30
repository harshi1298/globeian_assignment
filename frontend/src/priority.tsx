import { Link } from "react-router-dom";
import { Badge, date, label, Order, useRead, Wait } from "./order-view";
import { ChevronRight, CirclePause, TriangleAlert } from "lucide-react";
type PickOrder = Order & {
  effectiveUrgencyDate: string;
  reason: string;
  suggestion: string;
};
export function Priorities() {
  const { data, error, refetch } = useRead<PickOrder[]>("/priorities");
  return (
    <>
      <h1>Top priorities</h1>
      <p>
        Ranked by the earlier of the service target and the customer’s requested
        date. Check blockers before starting.
      </p>
      {!data ? (
        <Wait error={error} retry={refetch} />
      ) : !data.length ? (
        <div className="my-6 rounded-xl border border-border bg-white p-6">
          <h2>No open orders.</h2>
          <p>There is nothing to prioritize right now.</p>
          <Link to="/operations">View all orders</Link>
        </div>
      ) : (
        <ol className="grid gap-3 mt-6">
          {data.map((o, i) => (
            <li key={o.reference}>
              <Link
                to={"/operations/orders/" + o.reference}
                className="group grid grid-cols-[auto_1fr_auto] gap-3 sm:gap-5 rounded-xl bg-white border border-border px-3 py-4 sm:p-5 hover:no-underline! hover:border-primary focus-visible:border-primary"
              >
                <span className="rounded-lg bg-slate-100 h-9 w-9 grid place-items-center text-slate-700 tabular-nums">
                  #{i + 1}
                </span>
                <div className="min-w-0 text-slate-800 font-normal">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                    <span className="text-primary font-bold group-hover:underline">
                      {o.reference}
                    </span>
                    <Badge risk={o.risk} />
                    {o.stage === "ON_HOLD" ? (
                      <span className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-violet-900 bg-violet-50">
                        <CirclePause size={16} />
                        On hold
                      </span>
                    ) : (
                      label(o.stage)
                    )}
                  </div>
                  <div className="grid gap-3 md:grid-cols-[1fr_auto] mt-2">
                    <div>
                      <h2 className="text-xl leading-tight">{o.suggestion}</h2>
                      <p className="text-sm">
                        {o.reason} ·{" "}
                        <strong>{date(o.effectiveUrgencyDate)}</strong>
                      </p>
                      <div className="text-sm text-slate-600 wrap-anywhere">
                        {o.customerName} · {label(o.service)}
                      </div>
                    </div>
                    <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-1 text-sm md:text-right w-fit self-start">
                      <dt>Service due</dt>
                      <dd className="mr-0">{date(o.dueDate)}</dd>
                      {o.neededBy && (
                        <>
                          <dt>Needed by</dt>
                          <dd className="mr-0">{date(o.neededBy)}</dd>
                        </>
                      )}
                      <dt>In stage since</dt>
                      <dd className="mr-0">{date(o.stageSince)}</dd>
                    </dl>
                  </div>
                  {o.dataQualityFlags.map((flag) => (
                    <div
                      key={flag}
                      className="mt-3 flex gap-2 w-fit items-center rounded-md bg-amber-50 p-2 text-sm font-semibold text-amber-950"
                    >
                      <TriangleAlert size={17} className="shrink-0" /> {flag}
                    </div>
                  ))}
                </div>
                <ChevronRight className="self-center text-primary" size={19} />
              </Link>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
