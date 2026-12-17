import { describe, expect, it } from "vitest";
import { backtestForecast, ewma, forecastDemand, FORECAST_BACKTEST_MAX_MAPE, minutesUntilLocalCurfew, rankOpenCarts, shouldSendNudge } from "./index.js";

describe("forecasting", () => {
  it("computes curfew proximity in local time across midnight", () => {
    expect(minutesUntilLocalCurfew("22:30", Date.parse("2026-12-15T16:30:00Z"))).toBe(30);
    expect(minutesUntilLocalCurfew("22:30", Date.parse("2026-12-15T18:00:00Z"))).toBe(-60);
    expect(minutesUntilLocalCurfew("24:00", Date.now())).toBeUndefined();
  });
  it("calculates EWMA and rejects invalid alpha", () => {
    expect(ewma([10, 20, 30], 0.5)).toBe(22.5);
    expect(ewma([])).toBe(0);
    expect(() => ewma([1], 0)).toThrow(RangeError);
  });
  it("applies transparent factors and returns no more than three explanations", () => {
    const result = forecastDemand({ history: [18, 19, 20, 18, 21], mealType: "DINNER", messTasteRating: 2.1, event: { type: "EXAM", expectedParticipants: 900 }, minutesFromCurfew: 10, weatherFactor: 1.1 });
    expect(result.pointEstimate).toBeGreaterThan(20);
    expect(result.lower80).toBeLessThanOrEqual(result.pointEstimate);
    expect(result.upper80).toBeGreaterThanOrEqual(result.pointEstimate);
    expect(result.factors.length).toBe(3);
    expect(result.factors.some((factor) => factor.name === "messDislike")).toBe(true);
    expect(() => forecastDemand({ history: [-1], mealType: "DINNER" })).toThrow(RangeError);
    expect(() => forecastDemand({ history: [1], mealType: "DINNER", messTasteRating: 6 })).toThrow(RangeError);
  });
  it("backtests bounded synthetic patterns under the documented threshold", () => {
    const seasonal = Array.from({ length: 42 }, (_, index) => Math.round(40 + (index % 7 === 5 || index % 7 === 6 ? -6 : 3) + Math.sin(index) * 2));
    const result = backtestForecast(seasonal, 7);
    expect(result.predictions.length).toBe(35);
    expect(result.mape).toBeLessThan(FORECAST_BACKTEST_MAX_MAPE);
    expect(Number.isFinite(result.bias)).toBe(true);
    expect(() => backtestForecast([1, 2], 2)).toThrow(RangeError);
    expect(backtestForecast([0, 0, 0, 0], 2).mape).toBe(0);
  });
});

describe("nudge policy", () => {
  const base = { optedIn: true, forecastSpike: true, sentToday: 0, dailyCap: 2, quietHours: false, now: 100000, cooldownMs: 10000 };
  it("only sends for an opted-in student outside quiet hours and limits", () => {
    expect(shouldSendNudge(base).send).toBe(true);
    expect(shouldSendNudge({ ...base, optedIn: false }).send).toBe(false);
    expect(shouldSendNudge({ ...base, forecastSpike: false }).send).toBe(false);
    expect(shouldSendNudge({ ...base, quietHours: true }).send).toBe(false);
    expect(shouldSendNudge({ ...base, sentToday: 2 }).send).toBe(false);
    expect(shouldSendNudge({ ...base, lastSentAt: 99001 }).send).toBe(false);
    expect(shouldSendNudge({ ...base, lastSentAt: 1 }).send).toBe(true);
  });
});

describe("cart suggestions", () => {
  it("ranks affinity, cuisine, savings, and time remaining while dropping expired carts", () => {
    const carts = [
      { id: "expired", closesAt: 5, restaurantId: "r1", cuisinePreferences: ["Indian"], restaurantCuisines: ["Indian"], savingsEstimatePaise: 1000 },
      { id: "b", closesAt: 600000, restaurantId: "r1", cuisinePreferences: ["Indian"], restaurantCuisines: ["Indian"], savingsEstimatePaise: 400 },
      { id: "a", closesAt: 500000, restaurantId: "r2", cuisinePreferences: ["Indian"], restaurantCuisines: ["Indian"], savingsEstimatePaise: 800 },
    ];
    expect(rankOpenCarts(carts, 10, { r2: 2, r1: 0 }).map((cart) => cart.id)).toEqual(["a", "b"]);
  });
});
