import { Module } from "@nestjs/common";
import { CleanupScheduler } from "./cleanup.scheduler";
import { VotingDeadlineScheduler } from "./voting-deadline.scheduler";

@Module({
  providers: [CleanupScheduler, VotingDeadlineScheduler],
})
export class JobsModule {}