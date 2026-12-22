import http from "k6/http";
import { check, sleep } from "k6";
import { Rate, Trend } from "k6/metrics";

const errorRate = new Rate("errors");
const leaderboardDuration = new Trend("leaderboard_duration", true);
const voteDuration = new Trend("vote_duration", true);

export const options = {
  scenarios: {
    leaderboard_reads: {
      executor: "ramping-vus",
      startVUs: 1,
      stages: [
        { duration: "15s", target: 20 },
        { duration: "30s", target: 50 },
        { duration: "10s", target: 0 },
      ],
      exec: "leaderboard",
    },
    voting: {
      executor: "ramping-vus",
      startVUs: 1,
      stages: [
        { duration: "15s", target: 10 },
        { duration: "30s", target: 30 },
        { duration: "10s", target: 0 },
      ],
      exec: "vote",
      startTime: "5s",
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.02"],
    http_req_duration: ["p(95)<500"],
    leaderboard_duration: ["p(95)<300"],
    vote_duration: ["p(95)<400"],
    errors: ["rate<0.02"],
  },
};

const BASE_URL = __ENV.API_URL || "http://localhost:4000/api/v1";
const ORGANIZATION_ID = __ENV.ORGANIZATION_ID || "";
const ROUND_ID = __ENV.ROUND_ID || "";
const NOMINATION_ID = __ENV.NOMINATION_ID || "";
const ACCESS_TOKEN = __ENV.ACCESS_TOKEN || "";

function authHeaders() {
  return {
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ACCESS_TOKEN}`,
    },
  };
}

export function leaderboard() {
  const res = http.get(`${BASE_URL}/organizations/${ORGANIZATION_ID}/leaderboard`, authHeaders());
  leaderboardDuration.add(res.timings.duration);
  const ok = check(res, {
    "leaderboard status is 200": (r) => r.status === 200,
    "leaderboard has data": (r) => {
      try {
        return r.json("data.items") !== undefined;
      } catch {
        return false;
      }
    },
  });
  errorRate.add(!ok);
  sleep(Math.random() * 0.5 + 0.2);
}

export function vote() {
  if (!ROUND_ID || !NOMINATION_ID) {
    sleep(1);
    return;
  }
  const res = http.post(
    `${BASE_URL}/organizations/${ORGANIZATION_ID}/rounds/${ROUND_ID}/vote`,
    JSON.stringify({ nominationId: NOMINATION_ID }),
    authHeaders(),
  );
  voteDuration.add(res.timings.duration);
  // 201 = vote cast; 409 = already voted / round closed; both are expected under load.
  const ok = check(res, {
    "vote response is handled": (r) => [201, 409].includes(r.status),
  });
  errorRate.add(!ok);
  sleep(Math.random() * 0.5 + 0.2);
}
