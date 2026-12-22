import { z } from "zod";

const environmentSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    APP_NAME: z.string().min(1).default("Office Drama Simulator"),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).optional(),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    TRUST_PROXY: z.coerce.boolean().default(false),
    API_URL: z.string().url().default("http://localhost:4000"),
    WEB_URL: z.string().url().default("http://localhost:3000"),
    CORS_ORIGIN: z.string().min(1).default("http://localhost:3000"),
    DATABASE_URL: z
      .string()
      .url()
      .refine((value) => value.startsWith("postgresql://") || value.startsWith("postgres://"), {
        message: "DATABASE_URL must be a PostgreSQL connection string",
      }),
    REDIS_URL: z
      .string()
      .url()
      .refine((value) => value.startsWith("redis://") || value.startsWith("rediss://"), {
        message: "REDIS_URL must be a Redis connection string",
      }),
    JWT_ACCESS_SECRET: z.string().min(32).default("replace-with-at-least-32-random-characters"),
    JWT_ACCESS_TTL: z.string().default("15m"),
    JWT_REFRESH_TTL: z.string().default("7d"),
    COOKIE_DOMAIN: z.string().default("localhost"),
    COOKIE_SECURE: z.coerce.boolean().default(false),
    COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).default("lax"),
    CSRF_SECRET: z.string().min(32).default("replace-with-at-least-32-random-characters"),
    AUTH_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(10),
    GLOBAL_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(120),
    MAIL_HOST: z.string().default("localhost"),
    MAIL_PORT: z.coerce.number().int().positive().default(1025),
    MAIL_FROM: z.string().email().default("no-reply@officedrama.local"),
    MAIL_TRANSPORT: z.enum(["log", "smtp"]).default("log"),
    BULLMQ_PREFIX: z.string().default("office-drama"),
    OUTBOX_POLL_INTERVAL_MS: z.coerce.number().int().positive().default(2000),
    OUTBOX_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  })
  .passthrough();

export type Environment = z.infer<typeof environmentSchema>;

export function validateEnvironment(raw: Record<string, unknown>): Environment {
  const result = environmentSchema.safeParse(raw);

  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }

  return result.data;
}
