import { describe, expect, it } from "vitest";
import { awardReward, reconcileRewardBalance, rewardBalance, type RewardEntry } from "./ledger.js";

const proposed: RewardEntry = { userId: "u1", type: "MENU", points: 10, reason: "verified menu", refId: "m1", idempotencyKey: "menu:m1:u1", createdAt: 1 };
const good = { eligible: true, verified: false, independentConfirmations: 3, requiredConfirmations: 3, selfConfirmed: false, duplicate: false, trustScore: 80, points: 10, dailyRemaining: 10, weeklyRemaining: 20 };

describe("reward ledger", () => {
  it("awards idempotently after independent consensus and derives balance", () => {
    const first = awardReward([], good, proposed);
    const retry = awardReward(first.ledger, good, proposed);
    expect(first.awarded).toBe(true);
    expect(retry.awarded).toBe(false);
    expect(rewardBalance(first.ledger, "u1")).toBe(10);
    expect(reconcileRewardBalance(10, first.ledger, "u1")).toBe(true);
    expect(reconcileRewardBalance(12, first.ledger, "u1")).toBe(false);
  });
  it("blocks duplicate, self-confirmed, unverified, and untrusted submissions", () => {
    expect(awardReward([], { ...good, selfConfirmed: true }, proposed).fraudFlag).toBe("SELF_CONFIRMATION");
    expect(awardReward([], { ...good, duplicate: true }, proposed).fraudFlag).toBe("DUPLICATE_SIGNAL");
    expect(awardReward([], { ...good, independentConfirmations: 1 }, proposed).awarded).toBe(false);
    expect(awardReward([], { ...good, trustScore: 10 }, proposed).awarded).toBe(false);
    expect(awardReward([], { ...good, dailyRemaining: 0 }, proposed).awarded).toBe(false);
    expect(awardReward([proposed], good, proposed).ledger).toEqual([proposed]);
  });
  it("clips awards to daily and weekly remaining caps", () => {
    const result = awardReward([], { ...good, points: 10, dailyRemaining: 4, weeklyRemaining: 7 }, proposed);
    expect(result.ledger[0]?.points).toBe(4);
  });
});
