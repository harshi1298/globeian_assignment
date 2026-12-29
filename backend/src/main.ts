import "reflect-metadata";
import "dotenv/config";
import { NestFactory } from "@nestjs/core";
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
NestFactory.create(App).then(async (app) => {
  configure(app);
  await app.listen(3000, "127.0.0.1");
});
