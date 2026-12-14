import { describe, expect, it } from "vitest";
import { createTimer } from "./document";
import {
  ADJUST_STEP_MS,
  durationFromParts,
  formatDuration,
  timerRemainingMs,
} from "./timerMath";

describe("timerRemainingMs", () => {
  it("uses endsAt - now for running timers and clamps to zero", () => {
    const running = createTimer({
      status: "running",
      remainingMs: 99_000,
      endsAt: 15_000,
    });
    expect(timerRemainingMs(running, 10_000)).toBe(5_000);
    expect(timerRemainingMs(running, 20_000)).toBe(0);
  });

  it("uses remainingMs for idle, paused, and finished timers", () => {
    expect(
      timerRemainingMs(createTimer({ status: "idle", remainingMs: 7_000 }), 10_000),
    ).toBe(7_000);
    expect(
      timerRemainingMs(createTimer({ status: "paused", remainingMs: 3_000 }), 10_000),
    ).toBe(3_000);
    expect(
      timerRemainingMs(createTimer({ status: "finished", remainingMs: 0 }), 10_000),
    ).toBe(0);
    expect(
      timerRemainingMs(createTimer({ status: "paused", remainingMs: -500 }), 10_000),
    ).toBe(0);
  });
});

describe("formatDuration", () => {
  it("formats durations with ceiling seconds", () => {
    expect(formatDuration(0)).toBe("00:00");
    expect(formatDuration(59_600)).toBe("01:00");
    expect(formatDuration(61_000)).toBe("01:01");
    expect(formatDuration(3_661_000)).toBe("1:01:01");
  });
});

describe("durationFromParts", () => {
  it("parses valid minute and second parts", () => {
    expect(durationFromParts("1", "30")).toBe(90_000);
    expect(durationFromParts("", "30")).toBe(30_000);
    expect(durationFromParts("1", "")).toBe(60_000);
  });

  it("rejects zero, invalid, and out-of-range values", () => {
    expect(durationFromParts("0", "0")).toBeNull();
    expect(durationFromParts("1", "60")).toBeNull();
    expect(durationFromParts("-1", "5")).toBeNull();
    expect(durationFromParts("x", "5")).toBeNull();
    expect(durationFromParts("999999999999999999999", "0")).toBeNull();
  });
});

describe("ADJUST_STEP_MS", () => {
  it("is ten seconds", () => {
    expect(ADJUST_STEP_MS).toBe(10_000);
  });
});
