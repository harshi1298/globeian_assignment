import { Actions } from "./actions";
import {
  Badge,
  date,
  label,
  Order,
  QualityFlags,
  useRead,
  Wait,
} from "./order-view";
import { Link, useParams, useSearchParams } from "react-router-dom";

import { Card } from "./card";
import { Button } from "./button";
import { useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CircleAlert,
  Clock3,
  CirclePause,
  PackageCheck,
  Search,
  X,
} from "lucide-react";
import { Input } from "./input";
import "./orders.css";

type List = {
  businessDate: string;
  summary: Record<string, number>;
  matchedCount: number;
  orders: Order[];
};

const steps = ["RECEIVED", "DOCS_CHECKED", "SUBMITTED", "ISSUED", "DELIVERED"];
const stages = [...steps, "ON_HOLD"];
const risks = [
  { key: "LATE", icon: CircleAlert },
  { key: "AT_RISK", icon: AlertTriangle },
  { key: "ON_TRACK", icon: Clock3 },
  { key: "COMPLETED", icon: PackageCheck },
];

export function Dashboard() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const risk = risks.find((r) => r.key === params.get("risk"))?.key ?? "";
  const stage = stages.find((s) => s === params.get("stage")) ?? "";
  const descending = params.get("sort") === "desc";

  // Only the API's two supported filters go over the wire. Keep customer names out of URLs.
  const query = new URLSearchParams();
  if (stage) query.set("stage", stage);
  if (risk) query.set("risk", risk);
  const { data, error, refetch } = useRead<List>("/orders?" + query);
  const term = search.trim().toLowerCase();
  const rows = (data?.orders ?? [])
    .filter(
      (o) =>
        o.reference.toLowerCase().includes(term) ||
        o.customerName.toLowerCase().includes(term),
    )
    .sort((a, b) => {
      const byDate = a.dueDate.localeCompare(b.dueDate);
      return (
        (descending ? -byDate : byDate) ||
        a.reference.localeCompare(b.reference)
      );
    });

  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  }
  const filters = [
    { value: label(risk), remove: () => update("risk", "") },
    { value: label(stage), remove: () => update("stage", "") },
    { value: term ? search.trim() : "", remove: () => setSearch("") },
  ].filter((item) => item.value);

  return (
    <>
      <div className="overview-title">
        <div>
          <h1>Order overview</h1>
          <p>
            {data ? (
              <>
                <strong>{data.summary.OPEN} open</strong> of{" "}
                {data.summary.TOTAL} orders
              </>
            ) : (
              "Service desk"
            )}
          </p>
        </div>
        <div className="business-date">
          <CalendarDays size={17} /> Business date ·{" "}
          {date(data?.businessDate ?? null)}
        </div>
      </div>
      <div className="risk-cards" role="group" aria-label="Filter by risk">
        {risks.map(({ key, icon: Icon }) => (
          <button
            key={key}
            className={"risk-card " + key}
            type="button"
            aria-pressed={risk === key}
            onClick={() => update("risk", risk === key ? "" : key)}
          >
            <span>
              {label(key)} {risk === key && <Check size={16} strokeWidth={3} />}
            </span>
            <strong>{data?.summary[key] ?? "—"}</strong>
            <Icon aria-hidden size={22} />
          </button>
        ))}
      </div>
      <section className="order-panel" aria-label="Order list">
        <div className="order-tools">
          <label className="order-search">
            <Search size={17} aria-hidden />
            <Input
              type="search"
              aria-label="Search by reference or customer"
              placeholder="Search reference or customer"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <select
            aria-label="Stage"
            value={stage}
            onChange={(e) => update("stage", e.target.value)}
          >
            <option value="">All stages</option>
            {stages.map((s) => (
              <option key={s} value={s}>
                {label(s)}
              </option>
            ))}
          </select>
          <Button
            variant="outline"
            className="sort-button transition-none"
            onClick={() => update("sort", descending ? "" : "desc")}
            aria-label={
              "Sort by due date, currently " +
              (descending ? "latest first" : "earliest first")
            }
          >
            Due date {descending ? "↓" : "↑"}
            <span className="hidden min-[481px]:inline">
              {descending ? "Latest first" : "Earliest first"}
            </span>
          </Button>
        </div>
        <div className="order-filters">
          <span aria-live="polite">
            {data
              ? rows.length + (rows.length === 1 ? " result" : " results")
              : "Orders"}
          </span>
          {filters.map(({ value, remove }, i) => (
            <button
              key={i}
              className="filter-chip"
              onClick={remove}
              aria-label={"Remove filter " + value}
            >
              <span>{value}</span>
              <X size={14} />
            </button>
          ))}
          {!!filters.length && (
            <button
              className="clear"
              onClick={() => {
                setSearch("");
                setParams(descending ? { sort: "desc" } : {});
              }}
            >
              Clear filters
            </button>
          )}
        </div>
        {!data ? (
          <Wait error={error} retry={refetch} />
        ) : !rows.length ? (
          <div className="empty-orders">
            <Search aria-hidden />
            <h2>
              {data.summary.TOTAL
                ? "No orders match these filters."
                : "No orders yet."}
            </h2>
            <p>
              {data.summary.TOTAL
                ? "Try another reference, customer name or stage."
                : "Imported orders will appear here."}
            </p>
          </div>
        ) : (
          <table className="order-table">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Customer</th>
                <th>Service</th>
                <th>Stage</th>
                <th aria-sort={descending ? "descending" : "ascending"}>
                  Due date {descending ? "↓" : "↑"}
                </th>
                <th>Risk</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.reference}>
                  <td>
                    <Link to={"/operations/orders/" + o.reference}>
                      {o.reference}
                    </Link>
                  </td>
                  <td>
                    {o.customerName}
                    <QualityFlags flags={o.dataQualityFlags} />
                  </td>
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
        )}
      </section>
    </>
  );
}

function StageProgress({ order }: { order: Order }) {
  // A hold pauses the current step. It is never a required step on the way to delivery.
  const paused = order.stage === "ON_HOLD";
  const current = steps.indexOf(order.heldFrom ?? order.stage);
  return (
    <ol aria-label="Order progress" className="grid gap-2 md:grid-cols-5">
      {steps.map((step, index) => {
        const here = index === current;
        const done = index < current;
        const held = paused && here;
        return (
          <li
            key={step}
            aria-current={here ? "step" : undefined}
            className={
              "flex gap-2 items-center md:flex-col rounded-lg p-2 text-sm text-center " +
              (here
                ? "bg-teal-50 ring-1 ring-teal-600 font-bold"
                : "text-slate-600")
            }
          >
            <span
              aria-hidden
              className={
                "grid place-items-center size-7 rounded-full text-sm " +
                (done || here ? "bg-primary text-white" : "bg-slate-100")
              }
            >
              {held ? (
                <CirclePause size={18} />
              ) : done ? (
                <Check size={16} />
              ) : (
                index + 1
              )}
            </span>
            {held ? "On hold" : label(step)}
            {here && !held && (
              <span className="text-xs text-primary">Current stage</span>
            )}
            {held && (
              <span className="text-xs text-primary">From {label(step)}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
export function Detail() {
  const { reference } = useParams();
  const { data: o, error, refetch } = useRead<Order>("/orders/" + reference);
  if (!o) return <Wait error={error} retry={refetch} />;
  return (
    <>
      <small>
        {o.reference} · {label(o.service)}
      </small>
      <h1>{o.customerName}</h1>
      <Card>
        <div className="row">
          <h2>Order progress</h2>
          <Badge risk={o.risk} />
        </div>
        <StageProgress order={o} />
        <dl className="grid grid-cols-2 md:grid-cols-4 gap-3">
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
        {!!o.dataQualityFlags.length && (
          <div>
            <QualityFlags flags={o.dataQualityFlags} />
          </div>
        )}
        {o.heldFrom && (
          <div className="rounded-lg bg-amber-50 p-3 text-amber-950 wrap-anywhere">
            {o.holdReason && <strong>{o.holdReason}</strong>}
            <div>The service deadline continues during this hold.</div>
          </div>
        )}
      </Card>
      <Actions key={o.reference} order={o} />
    </>
  );
}
