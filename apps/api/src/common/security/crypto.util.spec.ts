import { normalizeEmail, parseDurationToMs, safeEqual, sha256 } from "./crypto.util";

describe("security utilities", () => {
  it("normalizes emails", () => {
    expect(normalizeEmail("  Owner@Example.COM ")).toBe("owner@example.com");
  });

  it("hashes deterministically with SHA-256", () => {
    expect(sha256("token")).toBe(sha256("token"));
    expect(sha256("token")).not.toBe(sha256("other"));
    expect(sha256("token")).toHaveLength(64);
  });

  it("compares tokens safely", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "longer")).toBe(false);
  });

  it("parses supported durations", () => {
    expect(parseDurationToMs("15m")).toBe(900_000);
    expect(parseDurationToMs("7d")).toBe(604_800_000);
    expect(() => parseDurationToMs("15 minutes")).toThrow();
  });
});