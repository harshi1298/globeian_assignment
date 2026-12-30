import { readFileSync } from "node:fs";
import { Db } from "./db";
import { ingest } from "./import";
import { view, plus, risk, valid } from "./calendar";
import { startTestApp } from "./test-app";
import request from "supertest";
import type { INestApplication } from "@nestjs/common";
import { hash } from "bcryptjs";
import { randomBytes } from "node:crypto";
import { JwtService } from "@nestjs/jwt";
import { transition } from "./workflow";
import { stages } from "./calendar";
import { rank } from "./priority";
let db: Db;
const rows = JSON.parse(readFileSync("../data/orders.json", "utf8"));
test("calendar boundaries", () => {
  expect(risk("ISSUED", "2027-01-11", "2027-01-12")).toBe("LATE");
  expect(risk("ISSUED", "2027-01-11", "2027-01-07")).toBe("AT_RISK");
  for (const d of [8, 9, 10])
    expect(plus("2027-01-" + String(d).padStart(2, "0"), 1)).toBe("2027-01-11");
  expect(plus("2026-12-31", 1)).toBe("2027-01-01");
  expect(valid("2027-02-29")).toBe(false);
  expect(
    ["08", "11", "12", "13", "14"].map((d) => risk("ON_HOLD", "2027-01-" + d)),
  ).toEqual(["LATE", "AT_RISK", "AT_RISK", "AT_RISK", "ON_TRACK"]);
});
test("official deadlines and seed idempotency", async () => {
  await ingest(db, rows);
  const a = (await db.order.findMany({ orderBy: { reference: "asc" } })).map(
    view,
  );
  expect(a.map((o) => o.dueDate)).toEqual(
    "07 11 12 18 30 15 13 13 06 08 22 08"
      .split(" ")
      .map((d) => (d === "30" ? "2026-12-30" : "2027-01-" + d)),
  );
  expect(
    ["LATE", "AT_RISK", "ON_TRACK", "COMPLETED"].map(
      (k) => a.filter((o) => o.risk === k).length,
    ),
  ).toEqual([4, 4, 3, 1]);
  expect(a[8].dataQualityFlags).toHaveLength(1);
  expect(await db.importQuarantine.count()).toBe(0);
});
test("quarantine is idempotent", async () => {
  for (let i = 0; i < 2; i++)
    await ingest(
      db,
      [
        null,
        { ...rows[0], customerName: "Conflict" },
        { ...rows[1], receivedOn: "invalid" },
      ],
      "test",
    );
  expect(await db.importQuarantine.count()).toBe(3);
  expect(await db.order.count()).toBe(12);
});

let app: INestApplication;
const http = () => request(app.getHttpServer());

test("private pair lookup and normalized email", async () => {
  const lookup = (reference: string, email: string) =>
    http().post("/api/tracking").send({ reference, email });
  for (const i of [2, 3, 6, 7, 8]) {
    const res = await lookup(
      rows[i].reference.toLowerCase(),
      rows[i].email.trim().toLowerCase(),
    )
      .expect(200)
      .expect("Cache-Control", "no-store");
    expect(Object.keys(res.body).sort()).toEqual([
      "reference",
      "service",
      "status",
      "targetDate",
    ]);
    expect(res.body.reference).toBe(rows[i].reference);
  }
  expect((await lookup("PT-9999", rows[0].email).expect(404)).body).toEqual(
    (await lookup("PT-1001", rows[1].email).expect(404)).body,
  );
  await lookup("PT-1001", "bad").expect(400);
});

const origin = "http://127.0.0.1:5173",
  password = randomBytes(16).toString("hex");

const auth = (path: string, cookie = "", site = origin) =>
  http()
    .post("/api/auth/" + path)
    .set("Origin", site)
    .set("Cookie", cookie)
    .send({});
const sign = (role: string) =>
  auth("login").send({ email: role + "@example.com", password });
const cookieOf = (r: request.Response) =>
  String(r.headers["set-cookie"][0]).split(";")[0];
const tokens: Record<string, string> = {};
let close: () => Promise<void>;
beforeEach(async () => {
  ({ app, db, close } = await startTestApp());
  await ingest(db, rows);
  const passwordHash = await hash(password, 4);
  for (const role of ["ADMIN", "OPERATOR", "VIEWER"]) {
    await db.user.create({
      data: {
        email: role.toLowerCase() + "@example.com",
        displayName: role,
        role,
        passwordHash,
      },
    });
    const r = await sign(role).expect(200);
    tokens[role] = "Bearer " + r.body.accessToken;
  }
});
afterEach(async () => {
  await close();
});
const get = (path: string, role = "VIEWER") =>
  http()
    .get("/api/" + path)
    .set("Authorization", tokens[role]);
test("JWT checks, rotation, replay and logout", async () => {
  await auth("login")
    .send({ email: "viewer@example.com", password: "wrong" })
    .expect(401);
  await http().get("/api/auth/me").expect(401);
  for (const t of [
    "bad",
    new JwtService().sign(
      { sub: 1 },
      { secret: process.env.JWT_SECRET, expiresIn: -1 },
    ),
  ])
    await http()
      .get("/api/auth/me")
      .set("Authorization", "Bearer " + t)
      .expect(401);
  expect((await get("auth/me").expect(200)).body).not.toHaveProperty(
    "passwordHash",
  );
  const login = await sign("ADMIN").expect(200);
  expect(login.headers["set-cookie"][0]).toMatch(/HttpOnly.*SameSite=Strict/);
  const a = cookieOf(login);
  await auth("refresh", a, "https://invalid.test").expect(403);
  const b = cookieOf(await auth("refresh", a).expect(200));
  expect(a).not.toBe(b);
  await auth("refresh", a).expect(401);
  await auth("refresh", b).expect(401);
  await http()
    .get("/api/auth/me")
    .set("Authorization", "Bearer " + login.body.accessToken)
    .expect(401);
  const c = cookieOf(await sign("VIEWER"));
  await auth("logout", c).expect(204);
  await auth("refresh", c).expect(401);
});
test("global summary and intersected filters for staff", async () => {
  await http().get("/api/orders").expect(401);
  for (const role of Object.keys(tokens)) {
    const { body } = await get("orders?stage=ON_HOLD&risk=LATE", role).expect(
      200,
    );
    expect(body.summary).toEqual({
      TOTAL: 12,
      OPEN: 11,
      LATE: 4,
      AT_RISK: 4,
      ON_TRACK: 3,
      COMPLETED: 1,
    });
    expect(body.matchedCount).toBe(1);
    expect(body.orders[0].reference).toBe("PT-1009");
  }
  expect((await get("orders/PT-1009")).body.dataQualityFlags).toHaveLength(1);
  await get("orders?risk=invalid").expect(400);
  expect((await get("orders?stage=DELIVERED&risk=LATE")).body.orders).toEqual(
    [],
  );
  await get("orders/PT-9999").expect(404);
});
test("ready work comes first, then held work, with deterministic ties", async () => {
  const orders: ReturnType<typeof view>[] = (await get("orders").expect(200))
    .body.orders;
  const queue = rank([...orders].reverse());
  expect(queue.map((o) => o.reference)).toEqual(
    [1, 12, 10, 2, 3, 7, 8, 11, 6, 9].map((i) => "PT-" + (1000 + i)),
  );
  expect(queue[7]).toMatchObject({
    risk: "ON_TRACK",
    effectiveUrgencyDate: "2027-01-14",
  });
  expect(queue[9]).toMatchObject({
    stage: "ON_HOLD",
    risk: "LATE",
    dataQualityFlags: ["Missing original hold reason"],
  });
  expect(
    rank(orders.filter((o) => o.stage === "ON_HOLD")).map((o) => o.reference),
  ).toEqual(["PT-1009", "PT-1004"]);
  expect(rank(orders, 1)[0].reference).toBe("PT-1001");
  expect(rank(orders.filter((o) => o.stage === "DELIVERED"))).toEqual([]);
  expect(rank(orders.slice(0, 2))).toHaveLength(2);
  for (const role of Object.keys(tokens))
    expect((await get("priorities", role).expect(200)).body).toEqual(queue);
  await get("priorities?limit=11").expect(400);
  expect((await get("priorities?limit=2")).body).toHaveLength(2);
  const resumed = await patch("1009", "resume", 0).expect(200);
  expect(resumed.body.risk).toBe("LATE");
  expect((await get("priorities?limit=1")).body[0].reference).toBe("PT-1009");
});
test("only sequential changes and valid resume", () => {
  for (const [i, stage] of stages.entries()) {
    const o = { stage, heldFrom: null };
    expect(transition(o, "advance")?.stage).toBe(
      i < 4 ? stages[i + 1] : undefined,
    );
    expect(!!transition(o, "hold", "x")).toBe(i < 4);
    expect(transition(o, "resume")).toBeNull();
    expect(transition(o, "hold", " ")).toBeNull();
  }
});
const patch = (
  ref: string,
  a: string,
  expectedVersion: number,
  extra = {},
  role = "OPERATOR",
) =>
  http()
    .patch("/api/orders/PT-" + ref + "/" + a)
    .set("Authorization", tokens[role])
    .send({ expectedVersion, ...extra });
test("guarded transitions, version conflicts, hold clock and actor snapshots", async () => {
  await patch("1003", "advance", 0, {}, "VIEWER").expect(403);
  await patch("1003", "advance", 0, { changedBy: "fake" }).expect(400);
  await patch("1003", "advance", 0, { newStage: "ISSUED" }).expect(400);
  await patch("1003", "advance", 0).expect(200);
  await patch("1003", "advance", 0).expect(409);
  await patch("1003", "hold", 1, { reason: " " }).expect(400);
  await patch("1003", "hold", 1, { reason: " missing page " }).expect(200);
  await patch("1003", "advance", 2).expect(409);
  expect((await patch("1003", "resume", 2).expect(200)).body).toMatchObject({
    stage: "DOCS_CHECKED",
    dueDate: "2027-01-12",
    version: 3,
    heldFrom: null,
    holdReason: null,
  });
  await ingest(db, rows);
  expect((await get("orders/PT-1003")).body).toMatchObject({
    version: 3,
    stage: "DOCS_CHECKED",
  });
  expect(await db.importQuarantine.count()).toBe(0);
  const events = (await get("orders/PT-1003/history")).body;
  expect(events).toHaveLength(3);
  expect(events[1]).toMatchObject({
    reason: "missing page",
    changedBy: "OPERATOR",
    orderVersion: 2,
  });
  await patch("1005", "advance", 0).expect(409);
  expect((await patch("1009", "resume", 0).expect(200)).body.stage).toBe(
    "DOCS_CHECKED",
  );
});
test("failed audit insert rolls back update so version zero can be retried once", async () => {
  await db.$executeRawUnsafe(
    "CREATE TRIGGER reject_event BEFORE INSERT ON OrderHistory BEGIN SELECT RAISE(ABORT,'test'); END",
  );
  try {
    await patch("1001", "advance", 0).expect(503);
    expect((await get("orders/PT-1001")).body).toMatchObject({
      version: 0,
      stage: "SUBMITTED",
    });
    expect((await get("orders/PT-1001/history")).body).toEqual([]);
  } finally {
    await db.$executeRawUnsafe("DROP TRIGGER reject_event");
  }

  // The failed attempt left the original version available. A success consumes it.
  const retry = await patch("1001", "advance", 0).expect(200);
  expect(retry.body).toMatchObject({ version: 1, stage: "ISSUED" });
  await patch("1001", "advance", 0).expect(409);
  expect((await get("orders/PT-1001/history")).body).toMatchObject([
    { previousStage: "SUBMITTED", newStage: "ISSUED", orderVersion: 1 },
  ]);
  expect((await get("orders/PT-1001")).body).toMatchObject({
    version: 1,
    stage: "ISSUED",
  });
});

test("admin-only safe summaries, employee lifecycle and revocation", async () => {
  for (const role of ["VIEWER", "OPERATOR"])
    for (const path of ["admin/users", "admin/quarantine"])
      await get(path, role).expect(403);
  await ingest(db, [null], "broken-row");
  const q = await get("admin/quarantine", "ADMIN").expect(200);
  expect(q.body).toHaveLength(1);
  expect(q.body[0]).not.toHaveProperty("payload");
  const users = (await get("admin/users", "ADMIN")).body;
  expect(users[0]).not.toHaveProperty("passwordHash");
  const edit = (id: number, data: object) =>
    http()
      .patch("/api/admin/users/" + id)
      .set("Authorization", tokens.ADMIN)
      .send(data);
  await edit(users[0].id, { active: false }).expect(409);
  await edit(users[0].id, { role: "VIEWER" }).expect(409);
  const create = (extra = {}) =>
    http()
      .post("/api/admin/users")
      .set("Authorization", tokens.ADMIN)
      .send({
        email: "New@Example.com",
        role: "VIEWER",
        displayName: "New staff",
        password,
        ...extra,
      });
  await create({ password: "short" }).expect(400);
  await create({ role: "OWNER" }).expect(400);
  const { body } = await create().expect(201);
  expect(body).not.toHaveProperty("passwordHash");
  await create().expect(409);
  const old = await sign("new").expect(200);
  await edit(body.id, { role: "OPERATOR" }).expect(200);
  await auth("refresh", cookieOf(old)).expect(401);
  const fresh = await sign("new").expect(200);
  await edit(body.id, { active: false }).expect(200);
  await sign("new").expect(401);
  await auth("refresh", cookieOf(fresh)).expect(401);
  await http()
    .get("/api/orders")
    .set("Authorization", "Bearer " + fresh.body.accessToken)
    .expect(401);
  await edit(body.id, { active: true }).expect(200);
  await sign("new").expect(200);
});
test("concurrent advance can commit only once", async () => {
  const results = await Promise.all([
    patch("1006", "advance", 0),
    patch("1006", "advance", 0),
  ]);
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  expect((await get("orders/PT-1006/history")).body).toHaveLength(1);
});
test("expired refresh, unauthenticated mutation, unknown fields", async () => {
  const login = await sign("VIEWER");
  await db.refreshSession.updateMany({
    where: { userId: login.body.user.id },
    data: { expiresAt: new Date(0) },
  });
  await auth("refresh", cookieOf(login)).expect(401);
  await http()
    .patch("/api/orders/PT-1002/advance")
    .send({ expectedVersion: 0 })
    .expect(401);
  await patch("1002", "advance", 0, { stage: "DELIVERED" }).expect(400);
  await patch("1002", "hold", 0, { reason: "a".repeat(501) }).expect(400);
});
test("logout immediately retires the access token", async () => {
  const login = await sign("OPERATOR").expect(200);
  await auth("logout", cookieOf(login)).expect(204);
  await http()
    .get("/api/auth/me")
    .set("Authorization", "Bearer " + login.body.accessToken)
    .expect(401);
});
test("a previous session cannot inherit a promotion", async () => {
  const login = await sign("VIEWER").expect(200);
  const id = login.body.user.id;

  await http()
    .patch("/api/admin/users/" + id)
    .set("Authorization", tokens.ADMIN)
    .send({ role: "OPERATOR" })
    .expect(200);
  await http()
    .get("/api/auth/me")
    .set("Authorization", "Bearer " + login.body.accessToken)
    .expect(401);
});
test("customer status explains a passed target only for late open orders", async () => {
  for (const [index, late] of [
    [8, true],
    [0, true],
    [1, false],
    [3, false],
    [4, false],
  ] as const) {
    const { reference, email } = rows[index];
    const { body } = await http()
      .post("/api/tracking")
      .send({ reference, email })
      .expect(200);
    expect(body.status.includes("The target date has passed.")).toBe(late);
    expect(body).not.toHaveProperty("risk");
    if (reference === "PT-1009") {
      expect(body.status).toContain("paused");
      expect(body.targetDate).toBe("2027-01-06");
    }
    if (reference === "PT-1005") expect(body.targetDate).toBeNull();
  }
});
test("import never accepts a reference longer than public lookup supports", async () => {
  await ingest(
    db,
    [{ ...rows[0], reference: "PT-" + "9".repeat(21) }],
    "oversized-reference",
  );
  expect(await db.order.count()).toBe(12);
  expect(await db.importQuarantine.count()).toBe(1);
});

test("possible duplicates remain separate across filtered reads, changes and tracking", async () => {
  const warning = "Possible duplicate";
  const refs = ["PT-1007", "PT-1008"];
  for (const url of ["orders", "priorities"]) {
    const { body } = await get(url).expect(200);
    const orders: ReturnType<typeof view>[] = body.orders ?? body;
    expect(
      orders
        .filter((o) => o.dataQualityFlags.includes(warning))
        .map((o) => o.reference),
    ).toEqual(refs);
  }
  const changed = await patch("1007", "advance", 0).expect(200);
  expect(changed.body.dataQualityFlags).toContain(warning);
  const filtered = await get("orders?stage=RECEIVED").expect(200);
  expect(filtered.body.orders).toContainEqual(
    expect.objectContaining({
      reference: "PT-1008",
      dataQualityFlags: [warning],
    }),
  );
  for (const [i, reference] of refs.entries()) {
    const { body } = await get("orders/" + reference).expect(200);
    expect(body).toMatchObject({
      reference,
      version: i === 0 ? 1 : 0,
      dataQualityFlags: [warning],
    });
    expect(body).not.toHaveProperty("email");
    const tracking = await http()
      .post("/api/tracking")
      .send({ reference, email: rows[6].email })
      .expect(200);
    expect(tracking.body.reference).toBe(reference);
    expect(tracking.body).not.toHaveProperty("dataQualityFlags");
    expect(tracking.body.status).not.toContain(warning);
  }
});

test("duplicate detection uses normalized email, receipt date and service together", async () => {
  const source = rows[0];
  await ingest(
    db,
    [
      { ...source, reference: "PT-2001", email: "other@example.com" },
      { ...source, reference: "PT-2002", service: "APOSTILLE" },
      { ...source, reference: "PT-2003", receivedOn: "2026-12-23" },
    ],
    "different",
  );
  expect((await get("orders/PT-1001")).body.dataQualityFlags).toEqual([]);
  await ingest(
    db,
    [
      {
        ...source,
        reference: "PT-2004",
        email: " " + source.email.toUpperCase() + " ",
      },
    ],
    "matching",
  );
  expect((await get("orders/PT-1001")).body.dataQualityFlags).toEqual([
    "Possible duplicate",
  ]);
  expect(await db.order.count()).toBe(16);
});

test("sign-out revokes the rotated session, clears the cookie and leaves another login active", async () => {
  const first = await sign("OPERATOR").expect(200);
  const rotated = await auth("refresh", cookieOf(first)).expect(200);
  const sessionCookie = cookieOf(rotated);
  const logout = await auth("logout", sessionCookie).expect(204);
  expect(logout.headers["set-cookie"][0]).toMatch(
    /^refresh=;.*Path=\/api\/auth;.*Expires=Thu, 01 Jan 1970/,
  );
  for (const response of [first, rotated]) {
    await http()
      .patch("/api/orders/PT-1006/advance")
      .set("Authorization", "Bearer " + response.body.accessToken)
      .send({ expectedVersion: 0 })
      .expect(401);
  }
  await auth("refresh", sessionCookie).expect(401);
  await auth("logout", sessionCookie).expect(204);
  const independent = await get("orders/PT-1006", "OPERATOR").expect(200);
  expect(independent.body.version).toBe(0);
});

test("priorities reserve up to two slots for late holds while keeping at least one movable", async () => {
  const sample: ReturnType<typeof view>[] = (await get("orders").expect(200))
    .body.orders;
  const base = sample[0];
  const make = (
    reference: string,
    stage: string,
    dueDate: string,
    risk: ReturnType<typeof view>["risk"],
  ): ReturnType<typeof view> => ({
    ...base,
    reference,
    stage,
    dueDate,
    neededBy: null,
    stageSince: "2027-01-01",
    heldFrom: stage === "ON_HOLD" ? "RECEIVED" : null,
    holdReason: stage === "ON_HOLD" ? "Waiting on customer" : null,
    risk,
    dataQualityFlags: [],
  });
  const movable = Array.from({ length: 10 }, (_, i) =>
    make(
      `PT-30${String(i).padStart(2, "0")}`,
      "SUBMITTED",
      "2027-01-12",
      "AT_RISK",
    ),
  );
  const lateHolds = [
    make("PT-4001", "ON_HOLD", "2027-01-05", "LATE"),
    make("PT-4002", "ON_HOLD", "2027-01-06", "LATE"),
    make("PT-4003", "ON_HOLD", "2027-01-07", "LATE"),
  ];
  const mixed = [...movable, ...lateHolds];
  expect(rank(mixed).map((o) => o.reference)).toEqual([
    ...movable.slice(0, 8).map((o) => o.reference),
    "PT-4001",
    "PT-4002",
  ]);
  expect(rank(mixed, 1).map((o) => o.reference)).toEqual(["PT-3000"]);
  expect(rank(mixed, 2).map((o) => o.reference)).toEqual(["PT-3000", "PT-4001"]);
  expect(rank(lateHolds, 10).map((o) => o.reference)).toEqual([
    "PT-4001",
    "PT-4002",
    "PT-4003",
  ]);
});

test("lookup accepts a padded, mixed-case reference and email", async () => {
  await http()
    .post("/api/tracking")
    .send({ reference: " pt-1003 ", email: " Mei.Tanaka@Example.COM " })
    .expect(200);
});
