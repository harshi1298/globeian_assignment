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
      const statusCode =
        error instanceof HttpException ? error.getStatus() : 503;
      const message =
        statusCode === 400
          ? "Check the submitted fields."
          : error instanceof HttpException
            ? error.message
            : "Service unavailable. Try again.";
      host
        .switchToHttp()
        .getResponse<Response>()
        .status(statusCode)
        .json({ statusCode, message });
    },
  });
  return app;
}
