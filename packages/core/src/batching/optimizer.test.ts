import { describe, expect, it } from "vitest";
import { bruteForceMinimumBatchCount, haversineMeters, optimizeBatches, type BatchCart, type BatchConfig } from "./optimizer.js";

const config: BatchConfig = { windowMinutes: 7, maxDropDistanceMeters: 500, maxItems: 20, maxWeightGrams: 10000, maxWaitMinutes: 20, riderTripCostPaise: 2000 };
const carts: BatchCart[] = [
  { id: "c1", restaurantId: "r1", lockedAt: 0, dropPoint: { lat: 19, lng: 72 }, clusterKey: "h1", itemCount: 2, weightGrams: 500, orderValuePaise: 10000, soloDeliveryCostPaise: 1000 },
  { id: "c2", restaurantId: "r1", lockedAt: 120000, dropPoint: { lat: 19.001, lng: 72 }, clusterKey: "h1", itemCount: 2, weightGrams: 500, orderValuePaise: 12000, soloDeliveryCostPaise: 1000 },
  { id: "c3", restaurantId: "r2", lockedAt: 180000, dropPoint: { lat: 19, lng: 72 }, clusterKey: "h1", itemCount: 1, weightGrams: 300, orderValuePaise: 9000, soloDeliveryCostPaise: 1000 },
  { id: "c4", restaurantId: "r1", lockedAt: 900000, dropPoint: { lat: 19, lng: 72 }, clusterKey: "h1", itemCount: 1, weightGrams: 300, orderValuePaise: 9000, soloDeliveryCostPaise: 1000 },
];

describe("batch optimizer", () => {
  it("groups compatible carts and respects restaurant, time, and capacity constraints", () => {
    const batches = optimizeBatches(carts, config);
    expect(batches.map((batch) => batch.cartIds)).toEqual([["c1", "c2"], ["c3"], ["c4"]]);
    for (const batch of batches) {
      expect(batch.itemCount).toBeLessThanOrEqual(config.maxItems);
      expect(batch.weightGrams).toBeLessThanOrEqual(config.maxWeightGrams);
    }
    expect(batches[0]?.ordersPerRiderTrip).toBe(2);
    expect(batches[0]?.estimatedRiderCostSavedPaise).toBe(0);
  });
  it("matches brute-force minimum on a small compatible case", () => {
    const small = carts.slice(0, 2);
    expect(optimizeBatches(small, config).length).toBe(bruteForceMinimumBatchCount(small, config));
    expect(bruteForceMinimumBatchCount([], config)).toBe(0);
    expect(() => bruteForceMinimumBatchCount(Array.from({ length: 11 }, (_, index) => ({ ...carts[0]!, id: String(index) })), config)).toThrow(RangeError);
  });
  it("measures geographic distance and separates distant drop points", () => {
    expect(haversineMeters({ lat: 0, lng: 0 }, { lat: 0, lng: 0 })).toBe(0);
    expect(haversineMeters({ lat: 0, lng: 0 }, { lat: 0, lng: 0.01 })).toBeGreaterThan(500);
    const distant: BatchCart[] = [{ ...carts[0]!, clusterKey: "" }, { ...carts[1]!, clusterKey: "", dropPoint: { lat: 0, lng: 0.01 } }];
    expect(optimizeBatches(distant, config)).toHaveLength(2);
    expect(() => optimizeBatches([{ ...carts[0]!, itemCount: 21 }], config)).toThrow(RangeError);
  });
});
