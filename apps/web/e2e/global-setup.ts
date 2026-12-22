import { execFileSync } from "node:child_process";

/**
 * E2E suites exercise auth endpoints many times from the same IP, which
 * legitimately trips the API rate limiter. Clear rate-limit keys from Redis
 * before the run (best effort: if Redis isn't reachable, continue anyway).
 */
export default async function globalSetup(): Promise<void> {
  const script =
    "local keys = redis.call('keys', ARGV[1]); for i, k in ipairs(keys) do redis.call('del', k) end; return #keys";

  try {
    execFileSync(
      "docker",
      ["compose", "exec", "-T", "redis", "redis-cli", "EVAL", script, "0", "rate:*"],
      { stdio: "ignore", timeout: 15_000 },
    );
  } catch {
    // Redis may be remote or unavailable; continue without clearing.
  }
}
