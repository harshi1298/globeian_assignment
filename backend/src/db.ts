import { PrismaClient } from "@prisma/client";
import { Global, Module, Injectable } from "@nestjs/common";
@Injectable()
export class Db extends PrismaClient {
  onModuleDestroy() {
    return this.$disconnect();
  }
}
@Global()
@Module({ providers: [Db], exports: [Db] })
export class Database {}
