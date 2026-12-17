import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { allocateLargestRemainder, calculateSharedFees, type FeeSchedule, type ParticipantItems } from "./index.js";

const schedule = (strategy: FeeSchedule["strategy"] = "PROPORTIONAL_TO_SUBTOTAL"): FeeSchedule => ({
  deliveryBasePaise: 3500,
  distanceBandPaise: 500,
  surgeBasisPoints: 10_000,
  packagingByCategoryPaise: { MEAL: 400, DRINK: 200 },
  consolidatedPackagingDiscountBasisPoints: 2500,
  platformFeePaise: 500,
  gstBasisPoints: 500,
  discountPaise: 1000,
  pointsToPaise: 25,
  rewardCapPercent: 20,
  strategy,
});

describe("fee allocation", () => {
  it("allocates exact paise totals for generated non-negative weights", () => {
    fc.assert(fc.property(fc.nat({ max: 1_000_000 }), fc.array(fc.nat({ max: 100_000 }), { minLength: 1, maxLength: 20 }), (total, weights) => {
      const keys = weights.map((_, index) => `user-${index}`);
      const shares = allocateLargestRemainder(total, weights, keys);
      expect(shares.reduce((sum, share) => sum + share, 0)).toBe(total);
      expect(shares.every((share) => share >= 0)).toBe(true);
    }), { numRuns: 500 });
  });

  it("uses participant identity for deterministic ties regardless of input order", () => {
    const forward = allocateLargestRemainder(8, [1, 1, 1], ["c", "a", "b"]);
    const reversed = allocateLargestRemainder(8, [1, 1, 1], ["b", "a", "c"]);
    expect(Object.fromEntries(["c", "a", "b"].map((key, index) => [key, forward[index]]))).toEqual(Object.fromEntries(["b", "a", "c"].map((key, index) => [key, reversed[index]])));
  });

  it("rejects invalid totals, weights, mismatched keys, and empty recipients", () => {
    expect(() => allocateLargestRemainder(-1, [1], ["a"])).toThrow(RangeError);
    expect(() => allocateLargestRemainder(1, [-1], ["a"])).toThrow(RangeError);
    expect(() => allocateLargestRemainder(1, [1], [])).toThrow(RangeError);
    expect(() => allocateLargestRemainder(1, [], [])).toThrow(RangeError);
    expect(allocateLargestRemainder(0, [], [])).toEqual([]);
    expect(allocateLargestRemainder(5, [0, 0], ["a", "b"])).toEqual([3, 2]);
  });

  it.each(["EQUAL", "PROPORTIONAL_TO_SUBTOTAL", "HYBRID"] as const)("reconciles fee breakdown under %s", (strategy) => {
    const participants: ParticipantItems[] = [
      { participantId: "alice", items: [{ itemId: "rice", category: "MEAL", quantity: 2, unitPricePaise: 9500 }], rewardPoints: 20 },
      { participantId: "bob", items: [{ itemId: "tea", category: "DRINK", quantity: 1, unitPricePaise: 2500 }], rewardPoints: 2 },
    ];
    const result = calculateSharedFees(participants, schedule(strategy));
    expect(result.participants.reduce((sum, person) => sum + person.totalPaise, 0)).toBe(result.totalPaise);
    expect(result.totalPaise).toBe(result.subtotalPaise + result.deliveryPaise + result.packagingPaise + result.platformPaise + result.taxPaise - result.discountPaise - result.rewardPaise);
    for (const person of result.participants) {
      expect(person.totalPaise).toBe(person.subtotalPaise + person.deliveryPaise + person.packagingPaise + person.platformPaise + person.taxPaise - person.discountPaise - person.rewardPaise);
      expect(person.savedPaise).toBe(Math.max(0, person.soloReferencePaise - person.totalPaise));
    }
  });

  it("caps redemption, prevents a negative payable, and rejects bad line items", () => {
    const person: ParticipantItems[] = [{ participantId: "alice", items: [{ itemId: "snack", category: "MEAL", quantity: 1, unitPricePaise: 50 }], rewardPoints: 10_000 }];
    const result = calculateSharedFees(person, { ...schedule(), discountPaise: 99_999, rewardCapPercent: 20 });
    expect(result.totalPaise).toBe(0);
    expect(result.rewardPaise).toBe(0);
    expect(() => calculateSharedFees([{ participantId: "a", items: [{ itemId: "x", category: "MEAL", quantity: 0, unitPricePaise: 5 }] }], schedule())).toThrow(RangeError);
    expect(() => calculateSharedFees([{ participantId: "a", items: [] }, { participantId: "a", items: [] }], schedule())).toThrow(RangeError);
    expect(() => calculateSharedFees([{ participantId: "a", items: [] }], { ...schedule(), rewardCapPercent: 200 })).toThrow(RangeError);
  });

  it("applies redemption only to the participant who requested points", () => {
    const result = calculateSharedFees([
      { participantId: "alice", items: [{ itemId: "meal-a", category: "MEAL", quantity: 1, unitPricePaise: 10000 }], rewardPoints: 100 },
      { participantId: "bob", items: [{ itemId: "meal-b", category: "MEAL", quantity: 1, unitPricePaise: 10000 }] },
    ], { ...schedule(), discountPaise: 0 });
    expect(result.participants.find((person) => person.participantId === "alice")?.rewardPaise).toBeGreaterThan(0);
    expect(result.participants.find((person) => person.participantId === "bob")?.rewardPaise).toBe(0);
    expect(result.rewardPaise).toBe(result.participants.reduce((sum, person) => sum + person.rewardPaise, 0));
  });
});
