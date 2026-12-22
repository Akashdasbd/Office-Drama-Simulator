import { Module } from "@nestjs/common";
import { LeaderboardCacheService } from "./leaderboard-cache.service";
import { LeaderboardWorkerService } from "./leaderboard.worker";

@Module({
  providers: [LeaderboardCacheService, LeaderboardWorkerService],
  exports: [LeaderboardCacheService, LeaderboardWorkerService],
})
export class LeaderboardModule {}