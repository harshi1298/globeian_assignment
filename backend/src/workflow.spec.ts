import { readFileSync } from "node:fs";
import { hash } from "bcryptjs";
import request from "supertest";
import { ingest } from "./import";
import { startTestApp } from "./test-app";
import { Action, transition } from "./workflow";

const active = ["RECEIVED", "DOCS_CHECKED", "SUBMITTED", "ISSUED"];

test("every stage and action pair allows only the documented moves", () => {
  for (const stage of [...active, "DELIVERED", "ON_HOLD"]) {
    for (const action of ["advance", "hold", "resume"] as Action[]) {
      const heldFrom = stage === "ON_HOLD" ? "SUBMITTED" : null;
      const next = transition({ stage, heldFrom }, action, "Waiting");
      const expected =
        stage === "ON_HOLD"
          ? action === "resume"
            ? "SUBMITTED"
            : null
          : stage === "DELIVERED" || action === "resume"
            ? null
            : action === "hold"
              ? "ON_HOLD"
              : [...active, "DELIVERED"][active.indexOf(stage) + 1];
      expect([stage, action, next?.stage ?? null]).toEqual([
        stage,
        action,
        expected,
      ]);
    }
  }
});

describe("API", () => {
  let context: Awaited<ReturnType<typeof startTestApp>>;
  let token: string;
  const http = () => request(context.app.getHttpServer());
  beforeEach(async () => {
    context = await startTestApp();
    await ingest(
      context.db,
      JSON.parse(readFileSync("../data/orders.json", "utf8")),
    );
    const email = "operator@example.com",
      password = "test-only-password";
    await context.db.user.create({
      data: {
        email,
        displayName: "Operator",
        role: "OPERATOR",
        passwordHash: await hash(password, 4),
      },
    });
    const login = await http()
      .post("/api/auth/login")
      .set("Origin", process.env.ORIGIN!)
      .send({ email, password })
      .expect(200);
    token = "Bearer " + login.body.accessToken;
  });
  afterEach(async () => {
    await context.close();
  });

  test("rejects a delivered hold and a blank reason without writing", async () => {
    const hold = (reference: string, reason?: string) =>
      http()
        .patch(`/api/orders/${reference}/hold`)
        .set("Authorization", token)
        .send({ expectedVersion: 0, reason });
    await hold("PT-1005", "Too late").expect(409);
    await hold("PT-1002", "   ").expect(400);
    await hold("PT-1002").expect(400);
    expect(await context.db.orderHistory.count()).toBe(0);
    expect(
      await context.db.order.count({ where: { version: { gt: 0 } } }),
    ).toBe(0);
  });

  test("bad request bodies are client errors, not outages", async () => {
    const post = (body: string) =>
      http()
        .post("/api/tracking")
        .set("Content-Type", "application/json")
        .send(body);
    await post("{bad").expect(400);
    const big = await post(JSON.stringify({ reference: "x".repeat(200000) }));
    expect(big.body).toEqual({
      statusCode: 413,
      message: "The request is too large.",
    });
  });
});
