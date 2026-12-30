import { useMutation } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { useRef } from "react";
import { api, client, message, session } from "./api";
import { type Order, useRead, Wait, label } from "./order-view";
import { Button } from "./button";
import { Card } from "./card";
import { Input } from "./input";
type Event = {
  action: string;
  previousStage: string;
  newStage: string;
  changedAt: string;
  changedBy: string;
  reason: string | null;
  orderVersion: number;
};
export function Actions({ order: o }: { order: Order }) {
  const url = "/orders/" + o.reference;
  const history = useRead<Event[]>(url + "/history");
  const user = session((s) => s.user)!;
  const dialog = useRef<HTMLDialogElement>(null);
  const change = useMutation({
    mutationFn: ({ action, reason }: { action: string; reason?: string }) =>
      api.patch(url + "/" + action, { expectedVersion: o.version, reason }),
    onSettled: () => client.invalidateQueries(),
  });
  // A lost response can follow a successful commit. Never suggest a blind retry.
  const uncertain = isAxiosError(change.error) && !change.error.response;
  return (
    <div className="grid gap-5 mt-5">
      {!uncertain && user.role !== "VIEWER" && o.stage !== "DELIVERED" && (
        <Card>
          <div className="row">
            {o.stage === "ON_HOLD" ? (
              <Button
                disabled={change.isPending}
                onClick={() => change.mutate({ action: "resume" })}
              >
                Resume · {label(o.heldFrom!)}
              </Button>
            ) : (
              <>
                <Button
                  disabled={change.isPending}
                  onClick={() => {
                    // Stages never move backwards, so confirm the final one.
                    if (
                      o.stage !== "ISSUED" ||
                      confirm("Mark as delivered? This cannot be undone.")
                    )
                      change.mutate({ action: "advance" });
                  }}
                >
                  Advance one stage
                </Button>
                <Button
                  variant="outline"
                  disabled={change.isPending}
                  onClick={() => dialog.current?.showModal()}
                >
                  Place on hold
                </Button>
              </>
            )}
            <p>Acting as {user.displayName}</p>
          </div>
          <dialog
            ref={dialog}
            className="m-auto p-7 rounded-xl backdrop:bg-black/40"
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                change.mutate({
                  action: "hold",
                  reason: String(new FormData(e.currentTarget).get("reason")),
                });
                e.currentTarget.reset();
                dialog.current?.close();
              }}
            >
              <h2>Place {o.reference} on hold</h2>
              <p>The service deadline will continue.</p>
              <label>
                Internal reason
                <Input
                  autoFocus
                  name="reason"
                  required
                  maxLength={500}
                  pattern=".*\S.*"
                />
              </label>
              <div className="row">
                <Button>Confirm hold</Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => dialog.current?.close()}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </dialog>
        </Card>
      )}
      {uncertain ? (
        <Card>
          <p role="alert">
            We lost the response. The change may have been saved. Reload and
            check the history before taking another action.
          </p>
          <Button onClick={() => window.location.reload()}>Reload order</Button>
        </Card>
      ) : (
        change.error && <p role="alert">{message(change.error)}</p>
      )}
      {change.isSuccess && <p role="status">Order updated.</p>}
      <Card>
        <h2>Change history</h2>
        {!history.data ? (
          <Wait error={history.error} />
        ) : !history.data.length ? (
          <p>No changes since import.</p>
        ) : (
          history.data.map((e) => (
            <div key={e.orderVersion}>
              <strong>
                {label(e.action)} · {label(e.previousStage)} →{" "}
                {label(e.newStage)}
              </strong>
              <p>
                {e.changedBy} · {new Date(e.changedAt).toLocaleString()}
              </p>
              {e.reason && <p>{e.reason}</p>}
            </div>
          ))
        )}
      </Card>
    </div>
  );
}
