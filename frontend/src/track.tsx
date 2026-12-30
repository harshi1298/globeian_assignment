import { useMutation } from "@tanstack/react-query";
import { api, message } from "./api";
import { Button } from "./button";
import { Card } from "./card";
import { Input } from "./input";
import { CalendarDays, FileCheck2, LockKeyhole, Search } from "lucide-react";
import { date, Loading } from "./order-view";
import { useEffect, useRef } from "react";

type TrackingResult = {
  reference: string;
  service: string;
  status: string;
  targetDate: string | null;
};

function Result({ order }: { order: TrackingResult }) {
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => {
    result.current?.scrollIntoView({ block: "nearest" });
  }, [order]);
  return (
    <div ref={result} role="status" aria-atomic="true" className="grid gap-3">
      <div className="flex items-center gap-2 font-semibold text-sm">
        <FileCheck2 size={18} className="shrink-0" aria-hidden />
        <span className="wrap-anywhere">
          {order.service} · {order.reference}
        </span>
      </div>
      <div>
        <h2 className="text-sm">Current status</h2>
        <div className="mt-1 text-base text-slate-900">{order.status}</div>
      </div>
      {order.targetDate && (
        <div className="border-t border-teal-800/20 pt-3">
          <div className="text-sm font-semibold flex items-center gap-2">
            <CalendarDays size={16} />
            Service target
          </div>
          <time dateTime={order.targetDate} className="block font-bold text-xl">
            {date(order.targetDate)}
          </time>
          <div className="text-sm text-slate-700">
            This is the target for completing your service. Actual delivery may
            vary.
          </div>
        </div>
      )}
    </div>
  );
}

export function Track() {
  const q = useMutation({
    mutationFn: async (data: FormData) =>
      (await api.post<TrackingResult>("/tracking", Object.fromEntries(data)))
        .data,
  });
  return (
    <section className="entry">
      <div>
        <small>Order tracking</small>
        <h1>Track your document</h1>
        <p>
          Enter the reference from your confirmation email and the email address
          you used to place the order.
        </p>
        <p className="flex gap-2 items-center text-sm mt-5">
          <LockKeyhole size={16} className="shrink-0" />
          For your privacy, both details must match.
        </p>
      </div>
      <Card>
        <form
          onChange={() => q.reset()}
          onSubmit={(e) => {
            e.preventDefault();
            q.mutate(new FormData(e.currentTarget));
          }}
        >
          <label>
            Order reference
            <Input
              name="reference"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="PT-1001"
              required
              disabled={q.isPending}
            />
          </label>
          <label>
            Email address
            <Input
              type="email"
              name="email"
              autoComplete="email"
              required
              disabled={q.isPending}
            />
          </label>
          <Button disabled={q.isPending}>
            <Search />
            {q.isPending
              ? "Checking…"
              : q.error
                ? "Retry lookup"
                : "Check status"}
          </Button>
        </form>
        {q.isPending && <Loading text="Looking up your order…" />}
        {q.error && <p role="alert">{message(q.error)}</p>}
        {q.data && <Result order={q.data} />}
      </Card>
    </section>
  );
}
