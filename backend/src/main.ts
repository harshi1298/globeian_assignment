import "reflect-metadata";
import "dotenv/config";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import type { Request, Response, NextFunction } from "express";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { plus, today } from "./calendar";
plus(today, 0);
import { App, configure } from "./app";
if (
  !process.env.JWT_SECRET ||
  process.env.JWT_SECRET.length < 32 ||
  !process.env.ORIGIN ||
  (process.env.ORIGIN !== "http://127.0.0.1:5173" &&
    !process.env.ORIGIN.startsWith("https://")) ||
  !Number.isSafeInteger(Number(process.env.ACCESS_SECONDS || 900)) ||
  Number(process.env.ACCESS_SECONDS || 900) < 1
)
  throw Error("Run npm run setup");
NestFactory.create<NestExpressApplication>(App).then(async (app) => {
  // Behind a host's proxy, the visitor's address arrives in X-Forwarded-For.
  if (process.env.TRUST_PROXY)
    app.set("trust proxy", Number(process.env.TRUST_PROXY));
  configure(app);
  // Once the React app is built, this server delivers it as well as the API.
  const web = join(__dirname, "../../frontend/dist");
  if (existsSync(web)) {
    app.useStaticAssets(web);
    app.use((req: Request, res: Response, next: NextFunction) =>
      req.method === "GET" && !req.path.startsWith("/api")
        ? res.sendFile(join(web, "index.html"))
        : next(),
    );
  }
  await app.listen(
    Number(process.env.PORT || 3000),
    process.env.HOST || "127.0.0.1",
  );
});
