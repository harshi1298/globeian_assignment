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
  return orders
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
    })
    .slice(0, limit);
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
