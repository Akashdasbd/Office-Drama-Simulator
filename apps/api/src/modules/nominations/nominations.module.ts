import { Module } from "@nestjs/common";
import { AuditLogsModule } from "../audit-logs/audit-logs.module";
import { OutboxModule } from "../outbox/outbox.module";
import { NominationsController } from "./nominations.controller";
import { NominationsService } from "./nominations.service";

@Module({
  imports: [AuditLogsModule, OutboxModule],
  controllers: [NominationsController],
  providers: [NominationsService],
  exports: [NominationsService],
})
export class NominationsModule {}
