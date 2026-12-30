import { Employees, Quarantine } from "./admin";
import { Priorities } from "./priority";
import { Dashboard, Detail } from "./orders";
import { useEffect, useState } from "react";
import {
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useMatch,
} from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { session, refresh, login, logout, message } from "./api";
import { Card } from "./card";
import { Button } from "./button";
import { Input } from "./input";
import {
  ClipboardList,
  ListOrdered,
  LogOut,
  Users,
  FileWarning,
} from "lucide-react";
import { Loading, label } from "./order-view";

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
          onChange={() => q.reset()}
          onSubmit={(e) => {
            e.preventDefault();
            q.mutate(new FormData(e.currentTarget));
          }}
        >
          <label>
            Work email
            <Input
              type="email"
              autoComplete="username"
              name="email"
              disabled={q.isPending}
              required
            />
          </label>
          <label>
            Password
            <Input
              type="password"
              autoComplete="current-password"
              name="password"
              disabled={q.isPending}
              required
            />
          </label>
          <Button disabled={q.isPending}>
            {q.isPending
              ? "Signing in…"
              : q.error
                ? "Retry sign in"
                : "Sign in"}
          </Button>
        </form>
        {q.isPending && <Loading text="Signing in…" />}
        {q.error && <p role="alert">{message(q.error)}</p>}
      </Card>
    </section>
  );
}
export function Staff() {
  const { user } = session();
  const inOrders = useMatch("/operations/orders/:reference");
  const overview = useMatch("/operations");
  const [ready, set] = useState(!!user);
  const out = useMutation({ mutationFn: logout });
  useEffect(() => {
    if (!ready)
      refresh()
        .catch(() => {})
        .finally(() => set(true));
  }, [ready]);
  if (!ready) return <Loading text="Checking session…" />;
  if (!user)
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<Navigate replace to="/login" />} />
      </Routes>
    );
  return (
    <>
      <div className="staff-bar">
        <nav aria-label="Staff">
          <Link
            to="/operations"
            aria-current={overview ? "page" : inOrders ? "location" : undefined}
          >
            <ClipboardList size={17} />
            Orders
          </Link>
          <NavLink to="/operations/priorities">
            <ListOrdered size={17} />
            Priorities
          </NavLink>
          {user.role === "ADMIN" && (
            <>
              <NavLink to="/admin/users">
                <Users size={17} />
                Employees
              </NavLink>
              <NavLink to="/admin/quarantine">
                <FileWarning size={17} />
                Quarantine
              </NavLink>
            </>
          )}
        </nav>
        <div className="account">
          <span>
            {user.displayName} · {label(user.role)}
          </span>
          <Button
            variant="outline"
            disabled={out.isPending}
            onClick={() => out.mutate()}
          >
            <LogOut />
            {out.error
              ? "Retry sign out"
              : out.isPending
                ? "Signing out…"
                : "Sign out"}
          </Button>
        </div>
      </div>
      {out.error && <p role="alert">Sign out failed. Please retry.</p>}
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
