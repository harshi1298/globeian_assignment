import { Controller, Get, Query } from "@nestjs/common";
import { IsIn, IsOptional } from "class-validator";
import { Allow } from "./auth";
import { Orders } from "./orders";
import { view } from "./calendar";
const suggestions: Record<string, string> = {
  RECEIVED: "Check documents",
  DOCS_CHECKED: "Prepare submission",
  SUBMITTED: "Follow up with authority",
  ISSUED: "Coordinate delivery",
  ON_HOLD: "Investigate blocker",
};
export function rank(orders: ReturnType<typeof view>[], limit = 10) {
  const sorted = orders
    .filter((o) => o.stage !== "DELIVERED")
    .map((o) => {
      const customer = o.neededBy && o.neededBy < o.dueDate;
      return {
        ...o,
        effectiveUrgencyDate: customer ? o.neededBy! : o.dueDate,
        reason: customer ? "Earlier customer deadline" : "Service target first",
        suggestion: suggestions[o.stage],
      };
    })
    .sort((a, b) => {
      const group =
        Number(a.stage === "ON_HOLD") - Number(b.stage === "ON_HOLD");
      if (group !== 0) return group;
      for (const k of [
        "effectiveUrgencyDate",
        "dueDate",
        "stageSince",
        "reference",
      ] as const) {
        if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1;
      }
      return 0;
    });
  const movable = sorted.filter((o) => o.stage !== "ON_HOLD");
  const lateHolds = sorted.filter(
    (o) => o.stage === "ON_HOLD" && o.risk === "LATE",
  );
  const reserved = Math.min(
    2,
    lateHolds.length,
    Math.max(0, limit - (movable.length ? 1 : 0)),
  );
  const pickedLate = lateHolds.slice(0, reserved);
  const pickedLateSet = new Set(pickedLate);
  const pickedMovable = movable.slice(0, limit - pickedLate.length);
  const rest = sorted.filter(
    (o) => o.stage === "ON_HOLD" && !pickedLateSet.has(o),
  );
  return [...pickedMovable, ...pickedLate, ...rest].slice(0, limit);
}
class Limit {
  @IsOptional()
  @IsIn(Array.from({ length: 10 }, (_, i) => String(i + 1)))
  limit?: string;
}
@Controller("priorities")
@Allow()
export class Priorities {
  constructor(private orders: Orders) {}
  @Get() async queue(@Query() q: Limit) {
    return rank(await this.orders.all(), Number(q.limit ?? 10));
  }
}
