import { useMutation } from "@tanstack/react-query";
import { api, client, message, session, User } from "./api";
import { Wait, useRead, label } from "./order-view";
import { Button } from "./button";
import { Input } from "./input";
import { Card } from "./card";
const options = ["VIEWER", "OPERATOR", "ADMIN"].map((r) => (
  <option key={r} value={r}>
    {label(r)}
  </option>
));
export function Employees() {
  const { data, error, refetch } = useRead<User[]>("/admin/users");
  const current = session((s) => s.user);
  const save = useMutation({
    mutationFn: async ({ id, body }: { id?: number; body: object }) => {
      if (id) await api.patch("/admin/users/" + id, body);
      else await api.post("/admin/users", body);
    },
    onSuccess: () => client.invalidateQueries(),
  });
  return (
    <>
      <h1>Employees</h1>
      <Card>
        <h2>Create employee</h2>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            const f = e.currentTarget;
            save.mutate(
              { body: Object.fromEntries(new FormData(f)) },
              { onSuccess: () => f.reset() },
            );
          }}
        >
          <label>
            Name
            <Input required name="displayName" maxLength={80} />
          </label>
          <label>
            Email
            <Input required type="email" name="email" />
          </label>
          <label>
            Password · 12+ characters, max 72 bytes
            <Input
              autoComplete="new-password"
              required
              type="password"
              name="password"
              minLength={12}
              maxLength={72}
            />
          </label>
          <label>
            Role<select name="role">{options}</select>
          </label>
          <Button disabled={save.isPending}>Create</Button>
        </form>
      </Card>
      {save.error && (
        <div className="row">
          <p role="alert">{message(save.error)}</p>
          <Button
            variant="outline"
            onClick={() => {
              save.reset();
              void refetch();
            }}
          >
            Refresh employees
          </Button>
        </div>
      )}
      {save.isSuccess && <p role="status">Employee saved.</p>}
      <div className="grid gap-3 mt-5">
        {!data ? (
          <Wait error={error} retry={refetch} />
        ) : !data.length ? (
          <p>No employees found. Create an employee above.</p>
        ) : (
          data.map((u) => (
            <Card key={u.id}>
              <div className="row">
                <div className="mr-auto">
                  <strong>{u.displayName}</strong>
                  <p>
                    {u.email} · {u.active ? "Active" : "Inactive"}
                  </p>
                </div>
                <select
                  aria-label={"Role for " + u.displayName}
                  disabled={current?.id === u.id || save.isPending}
                  value={u.role}
                  onChange={(e) => {
                    if (confirm("Change role and revoke refresh sessions?"))
                      save.mutate({ id: u.id, body: { role: e.target.value } });
                  }}
                >
                  {options}
                </select>
                <Button
                  disabled={current?.id === u.id || save.isPending}
                  variant="outline"
                  onClick={() => {
                    if (confirm("Change access for " + u.displayName + "?"))
                      save.mutate({ id: u.id, body: { active: !u.active } });
                  }}
                >
                  {u.active ? "Deactivate" : "Activate"}
                </Button>
              </div>
            </Card>
          ))
        )}
      </div>
    </>
  );
}
export function Quarantine() {
  const { data, error, refetch } = useRead<
    {
      source: string;
      row: number;
      reference: string | null;
      reason: string;
      createdAt: string;
    }[]
  >("/admin/quarantine");
  return (
    <>
      <h1>Import quarantine</h1>
      <Card>
        {!data ? (
          <Wait error={error} retry={refetch} />
        ) : !data.length ? (
          <p>No quarantined records. All imported rows passed validation.</p>
        ) : (
          data.map((r, i) => (
            <div key={i}>
              <strong>
                {r.reference ?? "Unknown reference"} · {r.reason}
              </strong>
              <p>
                {r.source} · Row {r.row} ·{" "}
                {new Date(r.createdAt).toLocaleString()}
              </p>
            </div>
          ))
        )}
      </Card>
    </>
  );
}
