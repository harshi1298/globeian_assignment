import { NestFactory } from "@nestjs/core";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { App, configure } from "./app";
import { Db } from "./db";
import { randomBytes } from "node:crypto";

export async function startTestApp() {
  const folder = mkdtempSync(join(tmpdir(), "paper-test-"));
  process.env.DATABASE_URL =
    "file:" + join(folder, "test.db").replaceAll("\\", "/");
  process.env.JWT_SECRET = randomBytes(48).toString("hex");
  process.env.ORIGIN = "http://127.0.0.1:5173";
  const app = configure(await NestFactory.create(App, { logger: false }));
  const db = app.get(Db);
  const close = async () => {
    await app.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
  };
  try {
    await app.init();
    const sql = readFileSync(
      "prisma/migrations/20261229212050_initial/migration.sql",
      "utf8",
    );
    for (const statement of sql.split(";"))
      if (statement.trim()) await db.$executeRawUnsafe(statement);
    return { app, db, close };
  } catch (error) {
    await close();
    throw error;
  }
}
