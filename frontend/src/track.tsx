import { useMutation } from "@tanstack/react-query";
import { api, message } from "./api";
import { Button } from "./button";
import { Card } from "./card";
import { Input } from "./input";
import { Search } from "lucide-react";
import { date } from "./order-view";
export function Track() {
  const q = useMutation({
    mutationFn: async (data: FormData) =>
      (
        await api.post<{
          reference: string;
          service: string;
          status: string;
          targetDate: string | null;
        }>("/tracking", Object.fromEntries(data))
      ).data,
  });
  return (
    <section className="entry">
      <div>
        <small>Customer services</small>
        <h1>Track your document</h1>
        <p>
          Find the reference on your confirmation email. Use the email address
          you gave us when ordering.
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
              placeholder="PT-1001"
              required
              disabled={q.isPending}
            />
          </label>
          <label>
            Email address
            <Input type="email" name="email" required disabled={q.isPending} />
          </label>
          <Button disabled={q.isPending}>
            <Search />
            {q.isPending ? "Checking…" : "Check status"}
          </Button>
        </form>
        {q.error && <p role="alert">{message(q.error)}</p>}
        {q.data && (
          <div role="status">
            <strong>
              {q.data.service} · {q.data.reference}
            </strong>
            <p>{q.data.status}</p>
            {q.data.targetDate && (
              <p>Service target · {date(q.data.targetDate)}</p>
            )}
          </div>
        )}
      </Card>
    </section>
  );
}
