import { Module } from "@nestjs/common";
import { AuditLogsModule } from "../audit-logs/audit-logs.module";
import { LeaderboardModule } from "../leaderboard/leaderboard.module";
import { OutboxModule } from "../outbox/outbox.module";
import { ResultsController } from "./results.controller";
import { ResultsService } from "./results.service";

@Module({
  imports: [AuditLogsModule, OutboxModule, LeaderboardModule],
  controllers: [ResultsController],
  providers: [ResultsService],
  exports: [ResultsService],
})
export class ResultsModule {}
