import { Actions } from "./actions";
import { Badge, date, label, Order, useRead, Wait } from "./order-view";
import { Link, useParams, useSearchParams } from "react-router-dom";

import { Card } from "./card";
import { Button } from "./button";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  CalendarDays,
  Check,
  CircleAlert,
  Clock3,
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

const stages = [
  "RECEIVED",
  "DOCS_CHECKED",
  "SUBMITTED",
  "ISSUED",
  "ON_HOLD",
  "DELIVERED",
];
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
  const { data, error } = useRead<List>("/orders?" + query);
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
            className="sort-button"
            onClick={() => update("sort", descending ? "" : "desc")}
            aria-label={
              "Sort by due date, currently " +
              (descending ? "latest first" : "earliest first")
            }
          >
            {descending ? <ArrowDownWideNarrow /> : <ArrowUpNarrowWide />}
            Due date · {descending ? "Latest first" : "Earliest first"}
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
          <Wait error={error} />
        ) : !rows.length ? (
          <div className="empty-orders">
            <Search aria-hidden />
            <h2>No orders match these filters.</h2>
            <p>Try another reference, customer name or stage.</p>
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
        )}
      </section>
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
