import "dotenv/config";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { hash } from "bcryptjs";
import { Db } from "./db";
import { ingest } from "./import";
import { view, plus, today } from "./calendar";
const db = new Db();
async function seed() {
  plus(today, 0);
  await ingest(db, JSON.parse(readFileSync("../data/orders.json", "utf8")));
  const file = process.env.DEMO_FILE ?? "demo.local";
  if (!existsSync(file))
    writeFileSync(
      file,
      JSON.stringify(
        ["ADMIN", "OPERATOR", "VIEWER"].map((role) => ({
          role,
          email: role.toLowerCase() + "@papertrail.test",
          password: randomBytes(15).toString("base64url"),
        })),
        null,
        2,
      ),
      { mode: 0o600, flag: "wx" },
    );
  for (const { role, email, password } of JSON.parse(
    readFileSync(file, "utf8"),
  ))
    await db.user.upsert({
      where: { email },
      update: {},
      create: {
        email,
        displayName: "Demo " + role,
        role,
        passwordHash: await hash(password, 12),
      },
    });
  const orders = (await db.order.findMany()).map(view);
  console.log({
    total: orders.length,
    open: orders.filter((o) => o.risk !== "COMPLETED").length,
    ...Object.fromEntries(
      ["LATE", "AT_RISK", "ON_TRACK", "COMPLETED"].map((k) => [
        k,
        orders.filter((o) => o.risk === k).length,
      ]),
    ),
    quarantine: await db.importQuarantine.count(),
  });
}
seed().finally(() => db.$disconnect());
