import { Action, transition } from "./workflow";
import { IsInt, Min, Length, IsString } from "class-validator";
import { Transform } from "class-transformer";
import { Staff } from "./auth";
import {
  Controller,
  Patch,
  Req,
  Body,
  ConflictException,
  Get,
  Query,
  Param,
  NotFoundException,
  Injectable,
  Module,
} from "@nestjs/common";
import { IsIn, IsOptional } from "class-validator";
import { Allow, AuthModule } from "./auth";
import { Db } from "./db";
import { stages, today, view } from "./calendar";
const risks = ["LATE", "AT_RISK", "ON_TRACK", "COMPLETED"];
class Filter {
  @IsOptional() @IsIn(stages) stage?: string;
  @IsOptional() @IsIn(risks) risk?: string;
}
class Change {
  @IsInt() @Min(0) expectedVersion!: number;
}
class Hold extends Change {
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @Length(1, 500)
  reason!: string;
}
@Injectable()
export class Orders {
  constructor(readonly db: Db) {}
  async change(
    reference: string,
    actor: Staff["actor"],
    action: Action,
    input: Change,
    reason?: string,
  ) {
    return this.db.$transaction(async (tx) => {
      const o = await tx.order.findUnique({ where: { reference } });
      if (!o) throw new NotFoundException();
      const stale = () =>
        new ConflictException(
          "This order changed. Review the refreshed details before retrying.",
        );
      if (o.version !== input.expectedVersion) throw stale();
      const next = transition(o, action, reason);
      if (!next)
        throw new ConflictException("Action unavailable at this stage.");
      const updated = await tx.order.updateMany({
        where: { id: o.id, version: o.version },
        data: { ...next, version: { increment: 1 }, stageSince: today },
      });
      if (!updated.count) throw stale();
      await tx.orderHistory.create({
        data: {
          orderId: o.id,
          previousStage: o.stage,
          newStage: next.stage,
          action,
          reason: next.holdReason,
          actorId: actor.id,
          changedBy: actor.displayName,
          orderVersion: o.version + 1,
        },
      });
      return view(await tx.order.findUniqueOrThrow({ where: { id: o.id } }));
    });
  }
  async history(reference: string) {
    await this.detail(reference);
    return this.db.orderHistory.findMany({
      where: { order: { reference } },
      orderBy: { orderVersion: "desc" },
      select: {
        previousStage: true,
        newStage: true,
        changedAt: true,
        changedBy: true,
        reason: true,
        orderVersion: true,
        action: true,
      },
    });
  }
  async all() {
    return (
      await this.db.order.findMany({ orderBy: { reference: "asc" } })
    ).map(view);
  }
  async detail(reference: string) {
    const order = await this.db.order.findUnique({ where: { reference } });
    if (!order) throw new NotFoundException("Order not found.");
    return view(order);
  }
  async list(filter: Filter) {
    const all = await this.all();
    const summary = {
      TOTAL: all.length,
      OPEN: 0,
      LATE: 0,
      AT_RISK: 0,
      ON_TRACK: 0,
      COMPLETED: 0,
    };
    const orders = all.filter((o) => {
      summary[o.risk]++;
      if (o.risk !== "COMPLETED") summary.OPEN++;
      return (
        (!filter.stage || o.stage === filter.stage) &&
        (!filter.risk || o.risk === filter.risk)
      );
    });
    return {
      businessDate: today,
      summary,
      matchedCount: orders.length,
      orders,
    };
  }
}
@Controller("orders")
@Allow()
class OrderRoutes {
  constructor(private service: Orders) {}
  @Get(":reference/history") history(@Param("reference") ref: string) {
    return this.service.history(ref);
  }
  @Patch(":reference/advance") @Allow("ADMIN", "OPERATOR") advance(
    @Param("reference") ref: string,
    @Req() req: Staff,
    @Body() input: Change,
  ) {
    return this.service.change(ref, req.actor, "advance", input);
  }
  @Patch(":reference/hold") @Allow("ADMIN", "OPERATOR") hold(
    @Param("reference") ref: string,
    @Req() req: Staff,
    @Body() input: Hold,
  ) {
    return this.service.change(ref, req.actor, "hold", input, input.reason);
  }
  @Patch(":reference/resume") @Allow("ADMIN", "OPERATOR") resume(
    @Param("reference") ref: string,
    @Req() req: Staff,
    @Body() input: Change,
  ) {
    return this.service.change(ref, req.actor, "resume", input);
  }
  @Get() list(@Query() filter: Filter) {
    return this.service.list(filter);
  }
  @Get(":reference") detail(@Param("reference") ref: string) {
    return this.service.detail(ref);
  }
}
@Module({
  imports: [AuthModule],
  controllers: [OrderRoutes],
  providers: [Orders],
  exports: [Orders],
})
export class OrdersModule {}
