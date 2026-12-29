import { INestApplication } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { hash } from "bcryptjs";
import request from "supertest";
import { Db } from "./db";
import { ingest } from "./import";
import { startTestApp } from "./test-app";
let app: INestApplication,
  db: Db,
  authorization: string,
  close: () => Promise<void>;
const api = () => request(app.getHttpServer());
const read = (path: string) =>
  api()
    .get("/api/" + path)
    .set("Authorization", authorization);

beforeEach(async () => {
  ({ app, db, close } = await startTestApp());
  const password = randomBytes(16).toString("hex");
  const email = "viewer@example.com";
  await db.user.create({
    data: {
      role: "VIEWER",
      displayName: "Test viewer",
      email,
      passwordHash: await hash(password, 4),
    },
  });
  const r = await api()
    .post("/api/auth/login")
    .set("Origin", process.env.ORIGIN!)
    .send({ email, password })
    .expect(200);
  authorization = "Bearer " + r.body.accessToken;
});
afterEach(async () => {
  await close();
});
test("no imported orders yields zero totals, an empty queue and no detail", async () => {
  const { body } = await read("orders").expect(200);
  expect(body).toMatchObject({
    orders: [],
    matchedCount: 0,
    summary: {
      TOTAL: 0,
      OPEN: 0,
      LATE: 0,
      AT_RISK: 0,
      ON_TRACK: 0,
      COMPLETED: 0,
    },
  });
  await read("priorities").expect(200, []);
  await read("orders/PT-1001").expect(404);
});
test("missing, malformed and repeated query inputs are rejected", async () => {
  for (const path of [
    "orders?stage=INVALID",
    "orders?stage=ISSUED&stage=RECEIVED",
    "orders?other=1",
    "priorities?limit=0",
    "priorities?limit=1.5",
  ])
    await read(path).expect(400);
  for (const body of [
    {},
    { reference: null, email: 42 },
    { reference: "PT-1001", email: "test@example.com", extra: true },
  ]) {
    const response = await api().post("/api/tracking").send(body).expect(400);
    expect(response.body).toEqual({
      statusCode: 400,
      message: "Check the submitted fields.",
    });
  }
});
test("all private reads and employee writes require authentication", async () => {
  for (const path of [
    "orders",
    "orders/PT-1001",
    "orders/PT-1001/history",
    "priorities",
    "admin/users",
    "admin/quarantine",
    "auth/me",
  ])
    await api()
      .get("/api/" + path)
      .expect(401);
  await api().post("/api/admin/users").send({}).expect(401);
  await api().patch("/api/admin/users/1").send({ active: false }).expect(401);
  await api()
    .post("/api/admin/users")
    .set("Authorization", authorization)
    .send({})
    .expect(403);
  await api()
    .patch("/api/admin/users/1")
    .set("Authorization", authorization)
    .send({ active: false })
    .expect(403);
});
test("a failed database read returns a sanitized 503 and recovers", async () => {
  await db.$executeRawUnsafe(
    'ALTER TABLE "Order" RENAME TO "UnavailableOrder"',
  );
  try {
    for (const route of ["orders", "priorities"]) {
      const r = await read(route)
        .expect(503)
        .expect("Cache-Control", "no-store");
      expect(r.body).toEqual({
        statusCode: 503,
        message: "Service unavailable. Try again.",
      });
    }
  } finally {
    await db.$executeRawUnsafe(
      'ALTER TABLE "UnavailableOrder" RENAME TO "Order"',
    );
  }
  await read("orders").expect(200);
});
test("40 open orders: bounded list and priority work under sequential and concurrent reads", async () => {
  const fixtures = Array.from({ length: 40 }, (_, i) => ({
    reference: "PT-" + (9000 + i),
    customerName: "Synthetic test",
    email: "load@example.com",
    service: "APOSTILLE",
    receivedOn: "2027-01-05",
    stage: "RECEIVED",
    stageSince: "2027-01-05",
  }));
  await ingest(db, fixtures, "performance-test");
  for (const route of ["orders", "priorities"]) {
    const check = async () => {
      const start = performance.now();
      const r = await read(route).expect(200);
      const elapsed = performance.now() - start;
      if (route === "orders") expect(r.body.matchedCount).toBe(40);
      else
        expect(r.body.map((o: { reference: string }) => o.reference)).toEqual(
          fixtures.slice(0, 10).map((o) => o.reference),
        );
      return elapsed;
    };
    await check();
    const timings = [];
    for (let i = 0; i < 30; i++) timings.push(await check());
    timings.sort((a, b) => a - b);
    const burst = performance.now();
    await Promise.all(Array.from({ length: 8 }, check));
    const burstMs = performance.now() - burst;
    console.info(route, "40 rows, 30 samples (ms)", {
      median: timings[14].toFixed(1),
      p95: timings[28].toFixed(1),
      eightConcurrent: burstMs.toFixed(1),
    });
    expect(timings[28]).toBeLessThan(1000);
    expect(burstMs).toBeLessThan(5000);
  }
}, 30000);
test("throttling returns a generic 429 with a retry interval", async () => {
  let status = 0;
  for (let i = 0; i <= 30; i++) {
    const r = await api().post("/api/tracking").send({});
    status = r.status;
    if (status === 429) {
      expect(Number(r.headers["retry-after"])).toBeGreaterThan(0);
      expect(r.body.statusCode).toBe(429);
      break;
    }
    expect(status).toBe(400);
  }
  expect(status).toBe(429);
  await api().post("/api/auth/login").send({}).expect(400);
});
