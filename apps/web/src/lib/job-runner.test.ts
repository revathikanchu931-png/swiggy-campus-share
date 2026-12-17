import { afterEach, describe, expect, it, vi } from "vitest";
import { InProcessJobRunner } from "./job-runner.js";

describe("InProcessJobRunner", () => {
  afterEach(() => vi.useRealTimers());

  it("runs a minute task once per UTC minute and stops cleanly", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T12:00:00.000Z"));
    const runner = new InProcessJobRunner();
    const job = vi.fn(async () => undefined);
    runner.schedule("minute", "* * * * *", job);

    await vi.advanceTimersByTimeAsync(5_000);
    expect(job).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(55_000);
    expect(job).toHaveBeenCalledTimes(2);

    runner.stop();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(job).toHaveBeenCalledTimes(2);
  });

  it("supports minute intervals and rejects schedules outside the supported contract", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T12:00:00.000Z"));
    const runner = new InProcessJobRunner();
    const job = vi.fn(async () => undefined);
    runner.schedule("two-minute", "*/2 * * * *", job);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(job).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(job).toHaveBeenCalledTimes(2);
    expect(() => runner.schedule("invalid", "0 * * * *", job)).toThrow("Unsupported job schedule");
    runner.stop();
  });
});

