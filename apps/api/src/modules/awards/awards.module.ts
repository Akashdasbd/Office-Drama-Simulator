import { Module } from "@nestjs/common";
import { AuditLogsModule } from "../audit-logs/audit-logs.module";
import { AwardsController } from "./awards.controller";
import { AwardsService } from "./awards.service";

@Module({
  imports: [AuditLogsModule],
  controllers: [AwardsController],
  providers: [AwardsService],
  exports: [AwardsService],
})
export class AwardsModule {}
