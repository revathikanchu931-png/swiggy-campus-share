import { describe, expect, it } from "vitest";
import { calculateEconomics } from "./index.js";

describe("unit economics", () => {
  it("calculates dashboard metrics from provided totals", () => {
    const result = calculateEconomics({ soloStudentCostPaise: [10000, 12000], sharedStudentCostPaise: [8000, 9000], orderValuesPaise: [20000, 30000], deliveredOrders: 4, riderTrips: 2, deliveryCostPaise: 8000, activeStudents: 2, windowWeeks: 1, completedCarts: 3, openedCarts: 5, abandonedCarts: 1, prepPredictions: 10, prepAccuratePredictions: 8, kitchenPeakOrders: 30, kitchenAverageOrders: 10, contributionPaise: 6000, rewardCostPaise: 500, govPaise: 10000, customerAcquisitionCostPerStudentPaise: 400 });
    expect(result.avgStudentCostSoloPaise).toBe(11000);
    expect(result.avgStudentCostSharedPaise).toBe(8500);
    expect(result.ordersPerRiderTrip).toBe(2);
    expect(result.ordersPerActiveStudentPerWeek).toBe(2);
    expect(result.cartCompletionRate).toBe(0.6);
    expect(result.prepAccuracyRate).toBe(0.8);
    expect(result.rewardCostPercentOfGov).toBe(5);
  });
  it("returns zero for empty denominators and series", () => {
    const result = calculateEconomics({ soloStudentCostPaise: [], sharedStudentCostPaise: [], orderValuesPaise: [], deliveredOrders: 0, riderTrips: 0, deliveryCostPaise: 0, activeStudents: 0, windowWeeks: 0, completedCarts: 0, openedCarts: 0, abandonedCarts: 0, prepPredictions: 0, prepAccuratePredictions: 0, kitchenPeakOrders: 0, kitchenAverageOrders: 0, contributionPaise: 0, rewardCostPaise: 0, govPaise: 0, customerAcquisitionCostPerStudentPaise: 0 });
    expect(Object.values(result).every((value) => value === 0)).toBe(true);
  });
});
