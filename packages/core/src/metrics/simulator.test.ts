import { describe, expect, it } from "vitest";
import { simulateSharing } from "./simulator.js";
import type { FeeSchedule } from "../fees/types.js";

const fees: FeeSchedule = { deliveryBasePaise: 3500, distanceBandPaise: 0, surgeBasisPoints: 10000, packagingByCategoryPaise: { MEAL: 500 }, consolidatedPackagingDiscountBasisPoints: 2500, platformFeePaise: 500, gstBasisPoints: 500, discountPaise: 0, pointsToPaise: 25, rewardCapPercent: 20, strategy: "PROPORTIONAL_TO_SUBTOTAL" };

describe("sharing simulator", () => {
  it("compares solo and shared cost with fewer rider trips", () => {
    const result = simulateSharing({ students: 100, sharedParticipationPercent: 80, participantsPerCart: 4, itemSubtotalPerStudentPaise: 15000, riderCostPerTripPaise: 3500, fees, peakOrderCount: 80, averageSlotOrderCount: 40 });
    expect(result.sharedCarts).toBe(20);
    expect(result.soloTrips).toBe(20);
    expect(result.riderTripsAfterSharing).toBe(40);
    expect(result.averageStudentCostSharedPaise).toBeLessThan(result.averageStudentCostSoloPaise);
    expect(result.riderCostSavedPaise).toBe(210000);
    expect(result.kitchenPeakToAverageAfter).toBeLessThan(result.kitchenPeakToAverageBefore);
  });
  it("handles no shared participation, small populations, and invalid settings", () => {
    const soloOnly = simulateSharing({ students: 3, sharedParticipationPercent: 0, participantsPerCart: 3, itemSubtotalPerStudentPaise: 10000, riderCostPerTripPaise: 0, fees, peakOrderCount: 4, averageSlotOrderCount: 0 });
    expect(soloOnly.riderTripsAfterSharing).toBe(3);
    expect(soloOnly.kitchenPeakToAverageBefore).toBe(0);
    expect(simulateSharing({ students: 0, sharedParticipationPercent: 50, participantsPerCart: 2, itemSubtotalPerStudentPaise: 0, riderCostPerTripPaise: 0, fees, peakOrderCount: 0, averageSlotOrderCount: 0 }).ordersPerRiderTrip).toBe(0);
    expect(() => simulateSharing({ students: -1, sharedParticipationPercent: 0, participantsPerCart: 2, itemSubtotalPerStudentPaise: 10, riderCostPerTripPaise: 1, fees, peakOrderCount: 0, averageSlotOrderCount: 1 })).toThrow(RangeError);
    expect(() => simulateSharing({ students: 2, sharedParticipationPercent: 120, participantsPerCart: 2, itemSubtotalPerStudentPaise: 10, riderCostPerTripPaise: 1, fees, peakOrderCount: 0, averageSlotOrderCount: 1 })).toThrow(RangeError);
  });
});
