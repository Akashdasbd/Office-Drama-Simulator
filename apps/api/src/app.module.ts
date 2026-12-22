import { MiddlewareConsumer, Module, NestModule } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { ScheduleModule } from "@nestjs/schedule";
import { validateEnvironment } from "./config/environment";
import { LoggingModule } from "./common/logging/logging.module";
import { ApiExceptionFilter } from "./common/http/api-exception.filter";
import { CsrfGuard } from "./common/http/csrf.guard";
import { RateLimitGuard } from "./common/http/rate-limit.guard";
import { RequestContextMiddleware } from "./common/http/request-context.middleware";
import { RequestLoggingMiddleware } from "./common/http/request-logging.middleware";
import { ResponseEnvelopeInterceptor } from "./common/http/response-envelope.interceptor";
import { AuditLogsModule } from "./modules/audit-logs/audit-logs.module";
import { AuthModule } from "./modules/auth/auth.module";
import { AwardsModule } from "./modules/awards/awards.module";
import { DepartmentsModule } from "./modules/departments/departments.module";
import { HealthModule } from "./modules/health/health.module";
import { JobsModule } from "./modules/jobs/jobs.module";
import { JwtModule } from "./modules/jwt/jwt.module";
import { LeaderboardModule } from "./modules/leaderboard/leaderboard.module";
import { MailModule } from "./modules/mail/mail.module";
import { MembershipsModule } from "./modules/memberships/memberships.module";
import { NominationsModule } from "./modules/nominations/nominations.module";
import { NotificationsModule } from "./modules/notifications/notifications.module";
import { OrganizationsModule } from "./modules/organizations/organizations.module";
import { QueuesModule } from "./modules/queues/queues.module";
import { QueuesWorkersModule } from "./modules/queues/queues-workers.module";
import { RealtimeModule } from "./modules/realtime/realtime.module";
import { ResultsModule } from "./modules/results/results.module";
import { RoundsModule } from "./modules/rounds/rounds.module";
import { VotesModule } from "./modules/votes/votes.module";
import { OutboxModule } from "./modules/outbox/outbox.module";
import { PrismaModule } from "./modules/prisma/prisma.module";
import { RedisModule } from "./modules/redis/redis.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: ["../../.env", ".env"],
      validate: validateEnvironment,
    }),
    LoggingModule,
    ScheduleModule.forRoot(),
    PrismaModule,
    RedisModule,
    JwtModule,
    QueuesModule,
    QueuesWorkersModule,
    OutboxModule,
    AuditLogsModule,
    MailModule,
    AuthModule,
    OrganizationsModule,
    MembershipsModule,
    DepartmentsModule,
    AwardsModule,
    RoundsModule,
    NominationsModule,
    ResultsModule,
    VotesModule,
    LeaderboardModule,
    NotificationsModule,
    RealtimeModule,
    JobsModule,
    HealthModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: CsrfGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RateLimitGuard,
    },
    {
      provide: APP_FILTER,
      useClass: ApiExceptionFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ResponseEnvelopeInterceptor,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(RequestContextMiddleware, RequestLoggingMiddleware)
      .forRoutes("*");
  }
}
