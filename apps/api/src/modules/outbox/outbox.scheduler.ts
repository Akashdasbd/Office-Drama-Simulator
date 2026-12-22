import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Interval } from "@nestjs/schedule";
import { OutboxProcessor } from "./outbox.processor";

@Injectable()
export class OutboxScheduler {
  private readonly logger = new Logger(OutboxScheduler.name);

  constructor(
    private readonly outboxProcessor: OutboxProcessor,
    private readonly config: ConfigService,
  ) {}

  @Interval(2000)
  async poll(): Promise<void> {
    if (this.config.get<string>("NODE_ENV") === "test") {
      return;
    }
    try {
      const processed = await this.outboxProcessor.tick();
      if (processed > 0) {
        this.logger.debug(`Processed ${processed} outbox events`);
      }
    } catch (error) {
      this.logger.warn(
        `Outbox poll failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}