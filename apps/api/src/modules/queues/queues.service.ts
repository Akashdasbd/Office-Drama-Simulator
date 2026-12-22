import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Queue, type JobsOptions } from "bullmq";
import { default as IORedis } from "ioredis";

export type QueueName = "notifications" | "email" | "leaderboard" | "voting-deadlines" | "cleanup";

@Injectable()
export class QueuesService implements OnModuleDestroy {
  private readonly logger = new Logger(QueuesService.name);
  private readonly queues = new Map<QueueName, Queue>();
  private readonly connections = new Set<IORedis>();

  constructor(private readonly config: ConfigService) {}

  getQueue(name: QueueName): Queue | undefined {
    const existing = this.queues.get(name);
    if (existing) {
      return existing;
    }
    if (this.enabled() === false) {
      return undefined;
    }

    try {
      const connection = this.createConnection();
      const queue = new Queue(name, {
        connection,
        prefix: this.config.get<string>("BULLMQ_PREFIX", "office-drama"),
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: "exponential", delay: 2_000 },
          removeOnComplete: { age: 3_600, count: 1_000 },
          removeOnFail: { age: 7 * 86_400 },
        },
      });
      this.connections.add(connection);
      this.queues.set(name, queue);
      return queue;
    } catch (error) {
      this.logger.warn(`Queue ${name} unavailable: ${error instanceof Error ? error.message : String(error)}`);
      return undefined;
    }
  }

  async add(name: QueueName, jobName: string, data: unknown, options?: JobsOptions): Promise<boolean> {
    const queue = this.getQueue(name);
    if (!queue) {
      return false;
    }
    try {
      await queue.add(jobName, data, options);
      return true;
    } catch (error) {
      this.logger.warn(
        `Failed to enqueue ${jobName} on ${name}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }

  enabled(): boolean {
    return this.config.get<string>("NODE_ENV") !== "test";
  }

  private createConnection(): IORedis {
    return new IORedis(this.config.get<string>("REDIS_URL", "redis://localhost:6379"), {
      maxRetriesPerRequest: null,
    });
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([...this.queues.values()].map((queue) => queue.close()));
    this.queues.clear();
    for (const connection of this.connections) {
      connection.disconnect();
    }
    this.connections.clear();
  }
}