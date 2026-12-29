import { Actions } from "./actions";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { api, message } from "./api";
import { Card } from "./card";
import { Button } from "./button";
export type Order = {
  reference: string;
  customerName: string;
  service: string;
  stage: string;
  dueDate: string;
  receivedOn: string;
  stageSince: string;
  neededBy: string | null;
  risk: string;
  version: number;
  heldFrom: string | null;
  holdReason: string | null;
  dataQualityFlags: string[];
};
type List = {
  businessDate: string;
  summary: Record<string, number>;
  matchedCount: number;
  orders: Order[];
};
export const label = (s: string) =>
  s
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/^./, (x) => x.toUpperCase())
    .replace("Docs checked", "Documents checked")
    .replace("Police cert", "Police certificate");
export const date = (s: string | null) =>
  s
    ? new Date(s).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : "—";
export function Badge({ risk }: { risk: string }) {
  return <span className={"pill " + risk}>{label(risk)}</span>;
}
export function useRead<T>(url: string) {
  return useQuery({
    queryKey: [url],
    queryFn: async ({ signal }) => (await api.get<T>(url, { signal })).data,
  });
}
export function Wait({ error }: { error: unknown }) {
  return error ? <p role="alert">{message(error)}</p> : <p>Loading…</p>;
}
export function Dashboard() {
  const [params, set] = useSearchParams();
  const { data, error } = useRead<List>("/orders?" + params);
  const filters = {
    stage: [
      "RECEIVED",
      "DOCS_CHECKED",
      "SUBMITTED",
      "ISSUED",
      "ON_HOLD",
      "DELIVERED",
    ],
    risk: ["LATE", "AT_RISK", "ON_TRACK", "COMPLETED"],
  };
  return (
    <>
      <small>Service desk · {date(data?.businessDate ?? null)}</small>
      <h1>Order overview</h1>
      <div className="metrics">
        {Object.entries(data?.summary ?? {}).map(([k, n]) => (
          <Card key={k}>
            <span>{label(k)}</span>
            <b className={k}>{n}</b>
          </Card>
        ))}
      </div>
      <div className="row my-6">
        {Object.entries(filters).map(([k, values]) => (
          <select
            key={k}
            aria-label={label(k)}
            value={params.get(k) ?? ""}
            onChange={(e) => {
              if (e.target.value) params.set(k, e.target.value);
              else params.delete(k);
              set(params);
            }}
          >
            <option value="">All {k}s</option>
            {values.map((v) => (
              <option key={v} value={v}>
                {label(v)}
              </option>
            ))}
          </select>
        ))}
        <Button variant="outline" onClick={() => set({})}>
          Clear filters
        </Button>
        <p className="ml-auto">{data?.matchedCount} results</p>
      </div>
      {!data ? (
        <Wait error={error} />
      ) : !data.orders.length ? (
        <p>No orders match these filters.</p>
      ) : (
        <div className="gridbox">
          <table>
            <thead>
              <tr>
                {[
                  "Reference",
                  "Customer",
                  "Service",
                  "Stage",
                  "Due date",
                  "Risk",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.orders.map((o) => (
                <tr key={o.reference}>
                  <td>
                    <Link to={"/operations/orders/" + o.reference}>
                      {o.reference}
                    </Link>
                  </td>
                  <td>{o.customerName}</td>
                  <td>{label(o.service)}</td>
                  <td>{label(o.stage)}</td>
                  <td>{date(o.dueDate)}</td>
                  <td>
                    <Badge risk={o.risk} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
export function Detail() {
  const { reference } = useParams();
  const { data: o, error } = useRead<Order>("/orders/" + reference);
  if (!o) return <Wait error={error} />;
  return (
    <>
      <small>
        {o.reference} · {label(o.service)}
      </small>
      <h1>{o.customerName}</h1>
      <Card>
        <div className="row">
          <h2>{label(o.stage)}</h2>
          <Badge risk={o.risk} />
        </div>
        <dl className="row">
          {Object.entries({
            Received: o.receivedOn,
            "Stage since": o.stageSince,
            "Service due": o.dueDate,
            "Needed by": o.neededBy,
          }).map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{date(v)}</dd>
            </div>
          ))}
        </dl>
        {o.heldFrom && (
          <p>
            Paused from {label(o.heldFrom)} ·{" "}
            {o.holdReason || o.dataQualityFlags.join(", ")}
          </p>
        )}
      </Card>
      <Actions key={o.reference} order={o} />
    </>
  );
}
