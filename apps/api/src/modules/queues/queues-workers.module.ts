import { Module } from "@nestjs/common";
import type { WorkerSpec } from "./queues.worker";
import { QueuesWorker } from "./queues.worker";
import { NotificationsModule } from "../notifications/notifications.module";
import { MailModule } from "../mail/mail.module";
import { LeaderboardModule } from "../leaderboard/leaderboard.module";
import { NotificationsWorkerService } from "../notifications/notifications.worker";
import { EmailWorkerService } from "../mail/email.worker";
import { LeaderboardWorkerService } from "../leaderboard/leaderboard.worker";

@Module({
  imports: [NotificationsModule, MailModule, LeaderboardModule],
  providers: [
    QueuesWorker,
    {
      provide: "QUEUE_WORKERS",
      useFactory: (
        notifications: NotificationsWorkerService,
        email: EmailWorkerService,
        leaderboard: LeaderboardWorkerService,
      ): WorkerSpec[] => [
        {
          queue: "notifications",
          processor: async ({ name, data }) => {
            switch (name) {
              case "nomination.received":
                await notifications.handleNominationCreated(data as { nominationId: string; payload: unknown });
                break;
              case "nomination.approved":
                await notifications.handleNominationApproved(data as { nominationId: string; payload: unknown });
                break;
              case "winner.announced":
                await notifications.handleWinnerAnnounced(data as { roundId: string; payload: { winners?: string[] } });
                break;
              default:
                break;
            }
          },
        },
        {
          queue: "email",
          processor: async ({ name, data }) => {
            switch (name) {
              case "winner.announced":
                await email.handleWinnerAnnounced(data as { payload: { winners?: string[] } });
                break;
              case "send-verification":
                await email.handleVerification(data as { to: string; token: string });
                break;
              default:
                break;
            }
          },
        },
        {
          queue: "leaderboard",
          processor: async ({ name, data }) => {
            switch (name) {
              case "recalculate":
                await leaderboard.recalculate(data as { organizationId?: string | null; roundId: string });
                break;
              default:
                break;
            }
          },
        },
      ],
      inject: [NotificationsWorkerService, EmailWorkerService, LeaderboardWorkerService],
    },
  ],
  exports: [QueuesWorker],
})
export class QueuesWorkersModule {}