import { createHash } from "node:crypto";
import { isEmail } from "class-validator";
import { Db } from "./db";
import { activeStages, valid, stages, targets } from "./calendar";
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
const clean = (s: unknown) => (typeof s === "string" ? s.trim() : "");
export async function ingest(db: Db, rows: unknown[], source = "orders.json") {
  for (const [index, item] of rows.entries()) {
    const r = (item ?? {}) as Record<string, unknown>;
    const reference = clean(r.reference).toUpperCase(),
      email = clean(r.email).toLowerCase(),
      customerName = clean(r.customerName),
      service = clean(r.service),
      stage = clean(r.stage),
      heldFrom = clean(r.heldFrom) || null,
      holdReason = clean(r.holdReason) || null;
    const { receivedOn, stageSince, neededBy = null } = r;
    const row = index + 1,
      payload = JSON.stringify(item);
    async function quarantine(reason: string) {
      const id = digest(JSON.stringify([source, row, payload]));
      await db.importQuarantine.upsert({
        where: { id },
        update: {},
        create: {
          id,
          reference: /^PT-\d{1,20}$/.test(reference) ? reference : null,
          row,
          source,
          payload,
          reason,
        },
      });
    }
    if (
      !/^PT-\d{1,20}$/.test(reference) ||
      !isEmail(email) ||
      !customerName ||
      !Object.hasOwn(targets, service)
    ) {
      await quarantine("Invalid identity or service");
      continue;
    }
    if (
      !valid(receivedOn) ||
      !valid(stageSince) ||
      stageSince < receivedOn ||
      (neededBy !== null && !valid(neededBy))
    ) {
      await quarantine("Invalid date");
      continue;
    }
    if (
      !stages.includes(stage) ||
      (stage === "ON_HOLD"
        ? !heldFrom || !activeStages.includes(heldFrom)
        : heldFrom || holdReason)
    ) {
      await quarantine("Invalid workflow state");
      continue;
    }
    const data = {
      reference,
      email,
      customerName,
      service,
      receivedOn,
      stage,
      stageSince,
      neededBy,
      heldFrom,
      holdReason,
    };
    const fingerprint = digest(JSON.stringify(data));
    const saved = await db.order.upsert({
      where: { reference },
      create: { ...data, fingerprint },
      update: {},
    });
    if (saved.fingerprint !== fingerprint)
      await quarantine("Conflicting reference");
  }
}
