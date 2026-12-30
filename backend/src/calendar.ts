import { UTCDate } from "@date-fns/utc";
import { addBusinessDays, formatISO } from "date-fns";
import type { Order } from "@prisma/client";
export const targets: Record<string, number> = {
  POLICE_CERT: 10,
  APOSTILLE: 7,
  FINGERPRINT: 3,
};
export const activeStages = ["RECEIVED", "DOCS_CHECKED", "SUBMITTED", "ISSUED"];
export const stages = [...activeStages, "DELIVERED", "ON_HOLD"];
export function valid(s: unknown): s is string {
  return (
    typeof s === "string" &&
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    !isNaN(Date.parse(s)) &&
    new Date(s).toISOString().startsWith(s)
  );
}
export function plus(s: string, n: number) {
  if (!valid(s)) throw Error("Invalid calendar date");
  return formatISO(addBusinessDays(new UTCDate(s), n), {
    representation: "date",
  });
}
export const today = process.env.BUSINESS_DATE ?? "2027-01-11";
const riskHorizon = plus(today, 2);
export function risk(stage: string, due: string, date = today) {
  return stage === "DELIVERED"
    ? "COMPLETED"
    : due < date
      ? "LATE"
      : due <= (date === today ? riskHorizon : plus(date, 2))
        ? "AT_RISK"
        : "ON_TRACK";
}
export function view(o: Order) {
  const dueDate = plus(o.receivedOn, targets[o.service]);
  return {
    reference: o.reference,
    customerName: o.customerName,
    service: o.service,
    receivedOn: o.receivedOn,
    stage: o.stage,
    stageSince: o.stageSince,
    neededBy: o.neededBy,
    heldFrom: o.heldFrom,
    holdReason: o.holdReason,
    version: o.version,
    dueDate,
    risk: risk(o.stage, dueDate),
    dataQualityFlags:
      o.stage === "ON_HOLD" && !o.holdReason
        ? ["Missing original hold reason"]
        : [],
  } as const;
}
