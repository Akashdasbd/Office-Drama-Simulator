import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Worker } from "bullmq";
import { default as IORedis } from "ioredis";

export interface WorkerSpec {
  queue: string;
  processor: (job: { name: string; data: unknown }) => Promise<void>;
}

@Injectable()
export class QueuesWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueuesWorker.name);
  private readonly workers: Worker[] = [];
  private readonly connections: IORedis[] = [];

  constructor(
    private readonly config: ConfigService,
    @Inject("QUEUE_WORKERS") private readonly specs: WorkerSpec[],
  ) {}

  async onModuleInit(): Promise<void> {
    if (this.config.get<string>("NODE_ENV") === "test") {
      return;
    }
    for (const spec of this.specs) {
      this.startWorker(spec);
    }
  }

  private startWorker(spec: WorkerSpec): void {
    try {
      const connection = new IORedis(this.config.get<string>("REDIS_URL", "redis://localhost:6379"), {
        maxRetriesPerRequest: null,
      });
      this.connections.push(connection);

      const worker = new Worker(
        spec.queue,
        async (job) => {
          try {
            await spec.processor({ name: job.name, data: job.data });
          } catch (error) {
            this.logger.warn(
              `Worker task ${spec.queue}:${job.name} failed: ${error instanceof Error ? error.message : String(error)}`,
            );
            throw error;
          }
        },
        {
          connection,
          prefix: this.config.get<string>("BULLMQ_PREFIX", "office-drama"),
          concurrency: 5,
        },
      );
      worker.on("failed", (job, error) => {
        this.logger.warn(`Job ${spec.queue}:${job?.name ?? "unknown"} failed: ${error.message}`);
      });
      this.workers.push(worker);
      this.logger.log(`Worker started for queue ${spec.queue}`);
    } catch (error) {
      this.logger.warn(`Cannot start worker for ${spec.queue}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled(this.workers.map((worker) => worker.close()));
    this.workers.length = 0;
    for (const connection of this.connections) {
      connection.disconnect();
    }
    this.connections.length = 0;
  }
}