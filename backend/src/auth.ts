import {
  Controller,
  Get,
  Post,
  Body,
  Req,
  Res,
  Injectable,
  ExecutionContext,
  SetMetadata,
  UseGuards,
  applyDecorators,
  UnauthorizedException,
  ForbiddenException,
  Module,
  HttpCode,
} from "@nestjs/common";
import { JwtService, JwtModule } from "@nestjs/jwt";
import { Reflector } from "@nestjs/core";
import { Request, Response } from "express";
import { randomBytes, randomUUID } from "node:crypto";
import { compare, hash } from "bcryptjs";
import { IsEmail, IsString, Length } from "class-validator";
import { Db } from "./db";
import { normalize } from "./tracking";
import { digest } from "./import";
export const profile = {
  id: true,
  email: true,
  displayName: true,
  role: true,
  active: true,
} as const;
export type Staff = Request & {
  actor: { id: number; displayName: string; role: string };
};
export const roles = ["ADMIN", "OPERATOR", "VIEWER"];
class Login {
  @normalize() @IsEmail() email!: string;
  @IsString() @Length(1, 72) password!: string;
}
function secret() {
  const key = process.env.JWT_SECRET;
  if (!key || key.length < 32) throw Error("Run setup to configure JWT_SECRET");
  return key;
}
@Injectable()
export class StaffGuard {
  constructor(
    private db: Db,
    private jwt: JwtService,
    private reflector: Reflector,
  ) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<Staff>();
    let id: number, familyId: string;
    try {
      const token =
        req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1] ?? "";
      const claims = this.jwt.verify<{ sub: number; sid: string; exp: number }>(
        token,
        {
          secret: secret(),
          algorithms: ["HS256"],
        },
      );
      id = claims.sub;
      familyId = claims.sid;
      if (
        !Number.isSafeInteger(id) ||
        typeof familyId !== "string" ||
        !familyId ||
        !Number.isSafeInteger(claims.exp)
      )
        throw Error();
    } catch {
      throw new UnauthorizedException();
    }
    const actor = await this.db.user.findUnique({
      where: {
        id,
        sessions: {
          some: { familyId, revokedAt: null, expiresAt: { gt: new Date() } },
        },
      },
      select: profile,
    });
    if (!actor?.active) throw new UnauthorizedException();
    const allowed = this.reflector.getAllAndOverride<string[]>("roles", [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!allowed?.includes(actor.role)) throw new ForbiddenException();
    req.actor = actor;
    return true;
  }
}
export const Allow = (...allowed: string[]) =>
  applyDecorators(
    SetMetadata("roles", allowed.length ? allowed : roles),
    UseGuards(StaffGuard),
  );
const ttl = 7 * 86400000;
const cookie = () => ({
  path: "/api/auth",
  httpOnly: true,
  secure: process.env.ORIGIN?.startsWith("https:") ?? true,
  sameSite: "strict" as const,
});
function origin(req: Request) {
  if (
    !process.env.ORIGIN ||
    req.headers.origin !== process.env.ORIGIN ||
    !req.is("application/json")
  )
    throw new ForbiddenException();
}
const token = () => randomBytes(48).toString("base64url");
// Unknown emails still pay for one bcrypt comparison, so response time
// does not reveal which accounts exist.
const decoyHash = hash(randomUUID(), 12);
@Controller("auth")
export class Auth {
  constructor(
    private db: Db,
    private jwt: JwtService,
  ) {}
  private issue(
    res: Response,
    raw: string,
    familyId: string,
    user: Staff["actor"],
  ) {
    const accessToken = this.jwt.sign(
      { sub: user.id, sid: familyId },
      {
        secret: secret(),
        expiresIn: Number(process.env.ACCESS_SECONDS || 900),
      },
    );
    res.cookie("refresh", raw, { ...cookie(), maxAge: ttl });
    return { accessToken, user };
  }
  @Post("login") @HttpCode(200) async login(
    @Body() input: Login,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    origin(req);
    const account = await this.db.user.findUnique({
      where: { email: input.email },
    });
    const matches = await compare(
      input.password,
      account?.passwordHash ?? (await decoyHash),
    );
    if (!account?.active || !matches || Buffer.byteLength(input.password) > 72)
      throw new UnauthorizedException("Invalid email or password.");
    const raw = token(),
      familyId = randomUUID();
    // Hash comparison can overlap an account edit. Recheck inside the write transaction.
    const user = await this.db.$transaction(async (tx) => {
      const current = await tx.user.findUnique({
        where: { id: account.id, active: true, updatedAt: account.updatedAt },
        select: profile,
      });
      if (!current)
        throw new UnauthorizedException("Invalid email or password.");
      await tx.refreshSession.create({
        data: {
          userId: current.id,
          tokenHash: digest(raw),
          familyId,
          expiresAt: new Date(Date.now() + ttl),
        },
      });
      return current;
    });
    return this.issue(res, raw, familyId, user);
  }
  @Post("refresh") @HttpCode(200) async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    origin(req);
    const raw = token(),
      tokenHash = digest(req.cookies.refresh || "");
    const user = await this.db.$transaction(async (tx) => {
      const session = await tx.refreshSession.findUnique({
        where: { tokenHash },
        include: { user: { select: profile } },
      });
      if (!session) return null;
      const { familyId, userId } = session;
      const now = new Date(),
        id = randomUUID();
      if (
        !session.user.active ||
        !(
          await tx.refreshSession.updateMany({
            where: { tokenHash, revokedAt: null, expiresAt: { gt: now } },
            data: { revokedAt: now, replacedBy: id },
          })
        ).count
      ) {
        await tx.refreshSession.updateMany({
          where: { familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        return null;
      }
      await tx.refreshSession.create({
        data: {
          id,
          userId,
          familyId,
          tokenHash: digest(raw),
          expiresAt: new Date(Date.now() + ttl),
        },
      });
      return { familyId, actor: session.user };
    });
    if (!user) {
      res.clearCookie("refresh", cookie());
      throw new UnauthorizedException();
    }
    return this.issue(res, raw, user.familyId, user.actor);
  }
  @Post("logout") @HttpCode(204) async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    origin(req);
    const session = await this.db.refreshSession.findUnique({
      where: { tokenHash: digest(req.cookies.refresh || "") },
    });
    if (session)
      await this.db.refreshSession.updateMany({
        where: { familyId: session.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    res.clearCookie("refresh", cookie());
  }
  @Get("me") @Allow() me(@Req() req: Staff) {
    return req.actor;
  }
}
@Module({
  imports: [JwtModule.register({})],
  controllers: [Auth],
  providers: [StaffGuard],
  exports: [StaffGuard, JwtModule],
})
export class AuthModule {}
