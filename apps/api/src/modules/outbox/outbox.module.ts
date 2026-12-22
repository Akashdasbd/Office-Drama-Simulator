import { Module } from "@nestjs/common";
import { OutboxProcessor } from "./outbox.processor";
import { OutboxScheduler } from "./outbox.scheduler";
import { OutboxService } from "./outbox.service";

@Module({
  providers: [OutboxService, OutboxProcessor, OutboxScheduler],
  exports: [OutboxService],
})
export class OutboxModule {}