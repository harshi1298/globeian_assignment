import { Employees, Quarantine } from "./admin";
import { Priorities } from "./priority";
import { Dashboard, Detail } from "./orders";
import { useEffect, useState } from "react";
import { Link, Navigate, Route, Routes } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { session, refresh, login, logout, message } from "./api";
import { Card } from "./card";
import { Button } from "./button";
import { Input } from "./input";
function Login() {
  const q = useMutation({ mutationFn: login });
  return (
    <section className="entry">
      <div>
        <small>Operations</small>
        <h1>Staff sign in</h1>
        <p>
          Review deadlines, resolve holds and follow each document through
          delivery.
        </p>
      </div>
      <Card>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            q.mutate(new FormData(e.currentTarget));
          }}
        >
          <label>
            Work email
            <Input type="email" autoComplete="username" name="email" required />
          </label>
          <label>
            Password
            <Input
              type="password"
              autoComplete="current-password"
              name="password"
              required
            />
          </label>
          <Button disabled={q.isPending}>
            {q.isPending ? "Signing in…" : "Sign in"}
          </Button>
        </form>
        {q.error && <p role="alert">{message(q.error)}</p>}
      </Card>
    </section>
  );
}
export function Staff() {
  const { user } = session();
  const [ready, set] = useState(!!user);
  const out = useMutation({ mutationFn: logout });
  useEffect(() => {
    if (!ready)
      refresh()
        .catch(() => {})
        .finally(() => set(true));
  }, [ready]);
  if (!ready) return <p>Checking session…</p>;
  if (!user)
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<Navigate replace to="/login" />} />
      </Routes>
    );
  return (
    <>
      <div className="row mb-8">
        <Link to="/operations">Orders</Link>
        <Link to="/operations/priorities">Priorities</Link>
        {user.role === "ADMIN" && (
          <>
            <Link to="/admin/users">Employees</Link>
            <Link to="/admin/quarantine">Quarantine</Link>
          </>
        )}
        <span className="ml-auto">
          {user.displayName} · {user.role}
        </span>
        <Button disabled={out.isPending} onClick={() => out.mutate()}>
          Sign out
        </Button>
      </div>
      {out.error && <p role="alert">Sign out failed. Retry.</p>}
      <Routes>
        {user.role === "ADMIN" && (
          <>
            <Route path="/admin/users" element={<Employees />} />
            <Route path="/admin/quarantine" element={<Quarantine />} />
          </>
        )}
        <Route path="/operations/priorities" element={<Priorities />} />
        <Route path="/operations" element={<Dashboard />} />
        <Route path="/operations/orders/:reference" element={<Detail />} />
        <Route path="*" element={<Navigate replace to="/operations" />} />
      </Routes>
    </>
  );
}
