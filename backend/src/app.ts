import { OrdersModule } from "./orders";
import { Priorities } from "./priority";
import { Admin } from "./admin";
import cookieParser from "cookie-parser";
import { AuthModule } from "./auth";
import {
  Module,
  Controller,
  Get,
  INestApplication,
  ValidationPipe,
  HttpException,
  ArgumentsHost,
  Logger,
} from "@nestjs/common";
import { Database } from "./db";
import { Tracking } from "./tracking";
import { rateLimit } from "express-rate-limit";
import type { Request, Response, NextFunction } from "express";
@Controller()
class Health {
  @Get("health") ready() {
    return { ok: true };
  }
}
@Module({
  imports: [Database, AuthModule, OrdersModule],
  controllers: [Health, Tracking, Priorities, Admin],
})
export class App {}
// Express body-parser errors are not HttpExceptions but carry their own 4xx status.
function clientStatus(error: unknown) {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === "number" && status >= 400 && status < 500
    ? status
    : undefined;
}
// Name and code only: database error messages can quote submitted data.
function logUnexpected(error: unknown) {
  const { name, code } = (error ?? {}) as { name?: string; code?: string };
  new Logger("Api").error(`Unhandled ${name ?? "error"} ${code ?? ""}`.trim());
}
const clientMessages: Record<number, string> = {
  400: "Check the submitted fields.",
  413: "The request is too large.",
};
export function configure(app: INestApplication) {
  app.use(cookieParser());
  app.setGlobalPrefix("api");
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  for (const path of ["/api/tracking", "/api/auth/login"]) {
    app.use(
      path,
      rateLimit({
        windowMs: 60000,
        limit: 30,
        message: {
          statusCode: 429,
          message: "Too many requests. Try again in one minute.",
        },
      }),
    );
  }
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.useGlobalFilters({
    catch(error: unknown, host: ArgumentsHost) {
      const known = error instanceof HttpException;
      const statusCode = known
        ? error.getStatus()
        : (clientStatus(error) ?? 503);
      if (!known && statusCode === 503) logUnexpected(error);
      const message =
        clientMessages[statusCode] ??
        (known ? error.message : "Service unavailable. Try again.");
      host
        .switchToHttp()
        .getResponse<Response>()
        .status(statusCode)
        .json({ statusCode, message });
    },
  });
  return app;
}
