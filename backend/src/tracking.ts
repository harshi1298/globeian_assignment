import {
  Body,
  Controller,
  Post,
  NotFoundException,
  HttpCode,
} from "@nestjs/common";
import { Transform } from "class-transformer";
import { Matches, IsEmail, MaxLength } from "class-validator";
import { Db } from "./db";
import { view } from "./calendar";
export const normalize = (upper = false) =>
  Transform(({ value }) =>
    typeof value === "string"
      ? upper
        ? value.trim().toUpperCase()
        : value.trim().toLowerCase()
      : value,
  );
class Lookup {
  @normalize(true) @Matches(/^PT-\d{1,20}$/) reference!: string;
  @normalize() @IsEmail() @MaxLength(254) email!: string;
}
const status: Record<string, string> = {
  RECEIVED: "We received your order and will check your documents.",
  DOCS_CHECKED: "We checked your documents. Submission is next.",
  SUBMITTED: "Your application is with the issuing authority.",
  ISSUED: "Your document has been issued. Delivery is next.",
  DELIVERED: "Your document has been delivered.",
  ON_HOLD: "Your order is paused. Please contact support@papertrail.test for the next step.",
};
const services: Record<string, string> = {
  POLICE_CERT: "Police certificate",
  FINGERPRINT: "Fingerprinting",
  APOSTILLE: "Apostille",
};
@Controller("tracking")
export class Tracking {
  constructor(private db: Db) {}
  @Post() @HttpCode(200) async lookup(@Body() input: Lookup) {
    const o = await this.db.order.findFirst({
      where: { reference: input.reference, email: input.email },
    });
    if (!o) throw new NotFoundException("Check your reference and email.");
    const { risk, dueDate } = view(o);
    const notice = risk === "LATE" ? " The target date has passed." : "";
    return {
      reference: o.reference,
      service: services[o.service],
      status: status[o.stage] + notice,
      targetDate: o.stage === "DELIVERED" ? null : dueDate,
    };
  }
}
