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
  const delivery = useRef<HTMLDialogElement>(null);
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
                    if (o.stage === "ISSUED") delivery.current?.showModal();
                    else change.mutate({ action: "advance" });
                  }}
                >
                  {o.stage === "ISSUED"
                    ? "Mark as delivered"
                    : "Advance one stage"}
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
            ref={delivery}
            aria-labelledby="delivery-title"
            aria-describedby="delivery-description"
            className="m-auto w-[min(420px,92%)] p-6 rounded-xl backdrop:bg-slate-950/50"
          >
            <h2 id="delivery-title">Mark {o.reference} as delivered?</h2>
            <p id="delivery-description">
              Confirm that {o.customerName} has received the document. This
              closes the order and cannot be undone.
            </p>
            <div className="row mt-5">
              <Button
                variant="outline"
                onClick={() => delivery.current?.close()}
              >
                Cancel
              </Button>
              <Button
                disabled={change.isPending}
                onClick={() => {
                  delivery.current?.close();
                  change.mutate({ action: "advance" });
                }}
              >
                Confirm delivery
              </Button>
            </div>
          </dialog>
          <dialog
            aria-labelledby="hold-title"
            aria-describedby="hold-description"
            ref={dialog}
            className="m-auto w-[min(420px,92%)] p-6 rounded-xl backdrop:bg-slate-950/50"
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
              <h2 id="hold-title">Place {o.reference} on hold</h2>
              <p id="hold-description">The service deadline will continue.</p>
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
        change.error && (
          <div className="row">
            <p role="alert">{message(change.error)}</p>
            <Button variant="outline" onClick={() => window.location.reload()}>
              Reload order
            </Button>
          </div>
        )
      )}
      {change.isSuccess && <p role="status">Order updated.</p>}
      <Card>
        <h2>Change history</h2>
        {!history.data ? (
          <Wait error={history.error} retry={history.refetch} />
        ) : !history.data.length ? (
          <p>No changes since import.</p>
        ) : (
          <ol aria-label="Changes, newest first" className="ml-2">
            {history.data.map((e) => (
              <li
                key={e.orderVersion}
                className="relative border-l-2 border-teal-100 pl-5 pb-6 last:border-transparent last:pb-0 wrap-anywhere"
              >
                <span
                  aria-hidden
                  className="absolute -left-[7px] top-1.5 size-3 rounded-full bg-primary ring-4 ring-teal-50"
                />
                <strong>
                  {label(e.action)} · {label(e.previousStage)} →{" "}
                  {label(e.newStage)}
                </strong>
                <p className="text-sm">
                  {e.changedBy} ·{" "}
                  <time dateTime={e.changedAt}>
                    {new Date(e.changedAt).toLocaleString()}
                  </time>
                </p>
                {e.reason && (
                  <p className="bg-slate-50 px-3 py-2 rounded-md w-fit">
                    {e.reason}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}
