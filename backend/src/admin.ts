import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Param,
  ParseIntPipe,
  Req,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from "@nestjs/common";
import {
  IsIn,
  IsEmail,
  Length,
  ValidateIf,
  IsBoolean,
  IsString,
  MaxLength,
} from "class-validator";
import { Transform } from "class-transformer";
import { hash } from "bcryptjs";
import { Prisma } from "@prisma/client";
import { normalize } from "./tracking";
import { Allow, Staff, roles, profile } from "./auth";
import { Db } from "./db";
class Create {
  @normalize() @IsEmail() @MaxLength(254) email!: string;
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @Length(1, 80)
  displayName!: string;
  @IsIn(roles) role!: string;
  @IsString() @Length(12, 72) password!: string;
}
class Edit {
  @ValidateIf((_, v) => v !== undefined) @IsIn(roles) role?: string;
  @ValidateIf((_, v) => v !== undefined) @IsBoolean() active?: boolean;
}
@Controller("admin")
@Allow("ADMIN")
export class Admin {
  constructor(private db: Db) {}
  @Get("users") users() {
    return this.db.user.findMany({ select: profile, orderBy: { id: "asc" } });
  }
  @Post("users") async create(@Body() input: Create) {
    const { displayName, email, role, password } = input;
    if (Buffer.byteLength(password) > 72 || password.trim().length < 12)
      throw new BadRequestException();
    const passwordHash = await hash(password, 12);
    try {
      return await this.db.user.create({
        data: { displayName, email, role, passwordHash },
        select: profile,
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === "P2002"
      )
        throw new ConflictException("Email already registered.");
      throw e;
    }
  }
  @Patch("users/:id") update(
    @Param("id", ParseIntPipe) id: number,
    @Body() data: Edit,
    @Req() req: Staff,
  ) {
    if (data.role === undefined && data.active === undefined)
      throw new BadRequestException();
    return this.db.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { id } });
      if (!user) throw new NotFoundException();
      if (data.active === false || (data.role && data.role !== "ADMIN")) {
        if (
          id === req.actor.id ||
          (user.active &&
            user.role === "ADMIN" &&
            (await tx.user.count({ where: { active: true, role: "ADMIN" } })) <=
              1)
        )
          throw new ConflictException(
            "Keep your own administrator account active.",
          );
      }
      await tx.refreshSession.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return tx.user.update({
        where: { id },
        data: { role: data.role, active: data.active },
        select: profile,
      });
    });
  }
  @Get("quarantine") quarantine() {
    return this.db.importQuarantine.findMany({
      select: {
        source: true,
        row: true,
        reference: true,
        reason: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }
}
