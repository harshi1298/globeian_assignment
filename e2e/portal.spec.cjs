const { test, expect } = require("@playwright/test");
const { mkdtempSync, readFileSync, rmSync } = require("node:fs");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const { randomBytes } = require("node:crypto");
const { hash } = require("bcryptjs");
let app, web, dir, origin;
const password = randomBytes(20).toString("hex");
test.beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "paper-browser-"));
  process.env.DATABASE_URL =
    "file:" + join(dir, "test.db").replaceAll("\\", "/");
  process.env.JWT_SECRET = randomBytes(48).toString("hex");
  process.env.BUSINESS_DATE = "2027-01-11";
  const { NestFactory } = require("@nestjs/core");
  const { App, configure } = require("../backend/dist/app");
  const { Db } = require("../backend/dist/db");
  const { ingest } = require("../backend/dist/import");
  app = configure(await NestFactory.create(App, { logger: false }));
  const db = app.get(Db);
  for (const sql of readFileSync(
    "backend/prisma/migrations/20261229212050_initial/migration.sql",
    "utf8",
  ).split(";"))
    if (sql.trim()) await db.$executeRawUnsafe(sql);
  await ingest(db, require("../data/orders.json"));
  const passwordHash = await hash(password, 4);
  for (const role of ["ADMIN", "VIEWER", "OPERATOR"])
    await db.user.create({
      data: {
        role,
        email: role.toLowerCase() + "@example.com",
        displayName: role,
        passwordHash,
      },
    });
  await app.listen(0, "127.0.0.1");
  const { createServer } = await import("vite");
  web = await createServer({
    root: "frontend",
    server: { port: 5188, proxy: { "/api": await app.getUrl() } },
  });
  await web.listen();
  origin = process.env.ORIGIN = "http://127.0.0.1:5188";
});
test.afterAll(async () => {
  await web?.close();
  await app?.close();
  if (dir) rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
});
async function login(page, role) {
  await page.goto(origin + "/login");
  await page.getByLabel("Work email").fill(role + "@example.com");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("tbody tr")).toHaveCount(12);
}
test("mobile customer tracking clears private results on a mismatch", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(origin + "/track");
  await page.getByLabel("Order reference").fill("PT-1003");
  await page.getByLabel("Email address").fill("mei.tanaka@example.com");
  await page.getByText("Check status").click();
  await expect(page.getByRole("status")).toContainText("12 Jan 2027");
  await page.getByLabel("Order reference").fill("PT-1004");
  await page.getByText("Check status").click();
  await expect(page.getByRole("alert")).toContainText("Check your reference");
  await expect(page.getByRole("status")).toHaveCount(0);
});
test("viewer filters, read-only, cookie refresh and logout", async ({
  page,
}) => {
  await login(page, "viewer");
  await page.reload();
  await page.getByLabel("Stage").selectOption("ON_HOLD");
  await page.getByRole("button", { name: /^Late / }).click();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.getByText("PT-1009").click();
  await expect(page.getByText(/Missing original hold reason/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Resume/ })).toHaveCount(0);
  await expect(page.getByText("Employees")).toHaveCount(0);
  await page.getByText("Priorities").click();
  await expect(page.locator('main a[href*="/orders/"]')).toHaveCount(10);
  await page.getByText("Sign out").click();
  await expect(page.getByLabel("Work email")).toBeVisible();
});
test("risk buttons, search and sorting keep order results understandable on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await login(page, "viewer");
  const late = page.getByRole("button", { name: /^Late / });
  await late.focus();
  await page.keyboard.press("Space");
  await expect(page).toHaveURL(/risk=LATE/);
  await expect(late).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("4 results")).toBeVisible();
  await page.getByLabel("Stage", { exact: true }).selectOption("ON_HOLD");
  await expect(page.getByText("1 result", { exact: true })).toBeVisible();
  await expect(late).toContainText("4");
  await page.reload();
  await expect(page.getByText("PT-1009")).toBeVisible();
  await expect(late).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Remove filter On hold" }).click();
  await late.click();
  const rows = page.locator("tbody tr");
  await expect(rows).toHaveCount(12);
  const search = page.getByRole("searchbox");
  await search.fill("priya");
  await expect(rows).toHaveCount(2);
  await expect(page).not.toHaveURL(/priya/i);
  await search.fill("pt-1006");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Tom Becker");
  await page.getByText("Clear filters").click();
  await expect(rows).toHaveCount(12);
  await expect(rows.first()).toContainText("PT-1005");
  await page.getByRole("button", { name: /Sort by due date/ }).click();
  await expect(rows.first()).toContainText("PT-1011");
  await expect(page).toHaveURL(/sort=desc/);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});

test("priority links put ready work first and keep the last blocker keyboard accessible", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await login(page, "viewer");
  await page.getByRole("link", { name: "Priorities" }).click();
  await expect(page.getByRole("link", { name: /#1 PT-1001/ })).toContainText(
    "Follow up with authority",
  );
  const blocker = page.getByRole("link", { name: /#10 PT-1009/ });
  await expect(blocker).toContainText("Investigate blocker");
  await expect(blocker).toContainText("Service target first");
  await expect(blocker).toContainText("On hold");
  await expect(blocker).toContainText("Missing original hold reason");
  await expect(page.getByRole("link", { name: /PT-1011/ })).toContainText(
    "Earlier customer deadline",
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await blocker.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/orders\/PT-1009$/);
  await page.goBack();
  await blocker.getByText("Investigate blocker").click();
  await expect(page).toHaveURL(/orders\/PT-1009$/);
});

test("operator advances, pauses and restores with history", async ({
  page,
}) => {
  await login(page, "operator");
  await page.getByText("PT-1003").click();
  await page.getByText("Advance one stage").click();
  await expect(page.getByRole("status")).toHaveText("Order updated.");
  await page.getByText("Place on hold").click();
  await page.getByLabel("Internal reason").fill("Waiting for confirmation");
  await page.getByText("Confirm hold").click();
  const current = page
    .getByRole("list", { name: "Order progress" })
    .locator('[aria-current="step"]');
  await expect(current).toContainText("On hold");
  await expect(current).toContainText("From Documents checked");
  await page.getByRole("button", { name: /Resume/ }).click();
  await expect(page.getByText(/Resume · On hold/)).toBeVisible();
  await expect(current).toContainText("Current stage");
  await expect(
    page
      .getByRole("list", { name: "Changes, newest first" })
      .getByRole("listitem"),
  ).toHaveCount(3);
  await expect(
    page.getByText("Waiting for confirmation", { exact: true }),
  ).toBeVisible();
});
test("administrator creates and deactivates staff and checks quarantine", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await login(page, "admin");
  await page.getByText("Employees").click();
  await page.getByLabel("Name", { exact: true }).fill("Sample staff");
  await page.getByLabel("Email", { exact: true }).fill("sample@example.com");
  await page.getByLabel(/Password/).fill(password);
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page.getByText("Sample staff", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  page.on("dialog", (d) => d.accept());
  await page.getByLabel("Role for Sample staff").selectOption("OPERATOR");
  await expect(page.getByLabel("Role for Sample staff")).toHaveValue(
    "OPERATOR",
  );
  await page.getByRole("button", { name: "Deactivate" }).last().click();
  await expect(page.getByText(/sample@example.com · Inactive/)).toBeVisible();
  await page.getByText("Quarantine", { exact: true }).click();
  await expect(page.getByText(/No quarantined/)).toBeVisible();
});
test("customer can recover after a dropped tracking request", async ({
  page,
}) => {
  await page.goto(origin + "/track");
  await page.getByLabel("Order reference").fill("PT-1003");
  await page.getByLabel("Email address").fill("mei.tanaka@example.com");
  await page.route(
    "**/api/tracking",
    (route) => route.abort("connectionfailed"),
    { times: 1 },
  );
  await page.getByText("Check status").click();
  await expect(page.getByRole("alert")).toContainText("Unable to connect");
  await page.getByRole("button", { name: "Retry lookup" }).click();
  await expect(page.getByRole("status")).toContainText("12 Jan 2027");
  await expect(page.getByRole("alert")).toHaveCount(0);
});
test("empty filters and priority queue have readable recovery states", async ({
  page,
}) => {
  await login(page, "viewer");
  await page.getByLabel("Stage").selectOption("DELIVERED");
  await page.getByRole("button", { name: /^Late / }).click();
  await expect(page.getByText("No orders match these filters.")).toBeVisible();
  await page.getByText("Clear filters").click();
  await expect(page.locator("tbody tr")).toHaveCount(12);
  await page.route("**/api/priorities", (route) => route.fulfill({ json: [] }));
  await page.getByText("Priorities").click();
  await expect(page.getByText("No open orders.")).toBeVisible();
});
test("a lost response after commit does not cause a second advance", async ({
  page,
}) => {
  await login(page, "operator");
  await page.getByText("PT-1002").click();
  let attempts = 0;
  await page.route("**/api/orders/PT-1002/advance", async (route) => {
    attempts++;
    const result = await route.fetch();
    expect(result.status()).toBe(200);
    await route.abort("connectionreset");
  });
  await page.getByText("Advance one stage").click();
  await expect(page.getByRole("alert")).toContainText("may have been saved");
  await expect(page.getByText("Advance one stage")).toHaveCount(0);
  await page.getByText("Reload order").click();
  await expect(
    page.getByText("Advance · Documents checked → Submitted"),
  ).toHaveCount(1);
  await expect(page.getByText("Advance one stage")).toBeEnabled();
  expect(attempts).toBe(1);
});
test("marking delivered needs confirmation", async ({ page }) => {
  await login(page, "operator");
  await page.getByText("PT-1010").click();
  await page.setViewportSize({ width: 360, height: 780 });
  const mark = page.getByRole("button", { name: "Mark as delivered" });
  const dialog = page.getByRole("dialog", {
    name: "Mark PT-1010 as delivered?",
  });
  await mark.click();
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(mark).toBeFocused();
  await mark.click();
  await dialog.getByText("Cancel").click();
  await expect(page.getByText("No changes since import.")).toBeVisible();
  await mark.click();
  await dialog.getByText("Confirm delivery").click();
  await expect(page.getByText("Advance · Issued → Delivered")).toBeVisible();
  await expect(mark).toHaveCount(0);
  await expect(page.locator('[aria-current="step"]')).toContainText(
    "Delivered",
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});
test("late customer notice is removed on a subsequent on-time lookup", async ({
  page,
}) => {
  await page.goto(origin + "/track");
  const lookup = async (ref, email) => {
    await page.getByLabel("Order reference").fill(ref);
    await page.getByLabel("Email address").fill(email);
    await page.getByText("Check status").click();
    await expect(page.getByRole("status")).toContainText(ref);
  };
  const status = page.getByRole("status");
  await lookup("PT-1004", "lucas.pereira@example.com");
  await expect(status).toContainText("Current status");
  await expect(status).toContainText("Your order is paused");
  await expect(status).not.toContainText(
    /Passport scan unreadable|OPERATOR|Change history|On track|At risk/i,
  );
  await lookup("PT-1005", "sara.haddad@example.com");
  await expect(status).toContainText("delivered");
  await expect(status.getByText("Service target")).toHaveCount(0);
  await lookup("PT-1009", "owen.clarke@example.com");
  await expect(page.getByRole("status")).toContainText(
    "The target date has passed.",
  );
  await expect(page.getByRole("status")).toContainText("6 Jan 2027");
  await expect(status).not.toContainText(
    /Missing original hold reason|\blate\b/i,
  );
  await lookup("PT-1002", "daniel.okoro@example.com");
  await expect(page.getByRole("status")).not.toContainText(
    "The target date has passed.",
  );
});
test("navigation identifies the current page and a failed read can be retried", async ({
  page,
}) => {
  await login(page, "viewer");
  const staff = page.getByRole("navigation", { name: "Staff" });
  await expect(staff.getByRole("link", { name: "Orders" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  let finish;
  const blocked = new Promise((resolve) => {
    finish = resolve;
  });
  await page.route(
    "**/api/priorities",
    async (route) => {
      await blocked;
      await route.abort("connectionfailed");
    },
    { times: 1 },
  );
  await staff.getByRole("link", { name: "Priorities" }).click();
  try {
    await expect(page.getByRole("status")).toHaveText("Loading…");
    await expect(
      staff.getByRole("link", { name: "Priorities" }),
    ).toHaveAttribute("aria-current", "page");
    await expect(staff.locator("[aria-current]")).toHaveCount(1);
  } finally {
    finish();
  }
  await expect(page.getByRole("alert")).toContainText("Unable to connect");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.locator('main a[href*="/orders/"]')).toHaveCount(10);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a version conflict asks the operator to review the order without retrying the change", async ({
  page,
}) => {
  await login(page, "operator");
  await page.getByText("PT-1006").click();
  let attempts = 0;
  await page.route("**/api/orders/PT-1006/advance", (route) => {
    attempts++;
    return route.fulfill({
      status: 409,
      json: {
        statusCode: 409,
        message:
          "This order changed. Review the refreshed details before retrying.",
      },
    });
  });
  await page.getByText("Advance one stage").click();
  await expect(page.getByRole("alert")).toContainText("This order changed");
  await page.getByRole("button", { name: "Reload order" }).click();
  await expect(page.getByText("No changes since import.")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(attempts).toBe(1);
});

test("both possible duplicates stay accessible and the customer never sees the warning", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await login(page, "operator");
  const flags = page.getByText("Possible duplicate", { exact: true });
  await expect(flags).toHaveCount(2);
  for (const ref of ["PT-1007", "PT-1008"]) {
    await expect(page.getByRole("row").filter({ hasText: ref })).toContainText(
      "Possible duplicate",
    );
  }
  await page.getByText("PT-1007").click();
  await expect(page.getByText(/^PT-1007 ·/)).toBeVisible();
  await expect(flags).toBeVisible();
  await page.getByRole("link", { name: "Priorities" }).click();
  for (const ref of ["PT-1007", "PT-1008"]) {
    await expect(
      page.getByRole("link", { name: new RegExp(ref) }),
    ).toContainText("Possible duplicate");
  }
  await page.getByRole("link", { name: /PT-1008/ }).click();
  await expect(page.getByText(/^PT-1008 ·/)).toBeVisible();
  await expect(flags).toBeVisible();
  await page.getByRole("link", { name: "Track an order" }).click();
  await page.getByLabel("Order reference").fill("PT-1008");
  await page.getByLabel("Email address").fill("priya.nair@example.com");
  await page.getByText("Check status").click();
  await expect(page.getByRole("status")).toContainText("PT-1008");
  await expect(page.getByRole("status")).not.toContainText(
    /duplicate|PT-1007/i,
  );
});

test("failed sign-out offers retry and success stays signed out after reload and Back", async ({
  page,
}) => {
  await login(page, "admin");
  await page.getByRole("link", { name: "Employees" }).click();
  await expect(page.getByText("Create employee")).toBeVisible();
  await page.route(
    "**/api/auth/logout",
    (route) => route.abort("connectionfailed"),
    { times: 1 },
  );
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("alert")).toContainText("Sign out failed");
  await page.getByRole("button", { name: "Retry sign out" }).click();
  await expect(
    page.getByRole("heading", { name: "Staff sign in" }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Work email")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel("Work email")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Staff" })).toHaveCount(0);
  await expect(page.locator("tbody tr")).toHaveCount(0);
});
