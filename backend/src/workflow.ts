import { stages } from "./calendar";
export type Action = "advance" | "hold" | "resume";
export function transition(
  o: { stage: string; heldFrom: string | null },
  action: Action,
  reason?: string,
) {
  const active = stages.slice(0, 4);
  const i = active.indexOf(o.stage);
  if (
    action === "resume" &&
    o.stage === "ON_HOLD" &&
    o.heldFrom &&
    active.includes(o.heldFrom)
  )
    return { stage: o.heldFrom, heldFrom: null, holdReason: null };
  if (i < 0) return null;
  if (action === "advance")
    return { stage: stages[i + 1], heldFrom: null, holdReason: null };
  if (action === "hold" && reason?.trim() && reason.trim().length <= 500)
    return { stage: "ON_HOLD", heldFrom: o.stage, holdReason: reason.trim() };
  return null;
}
