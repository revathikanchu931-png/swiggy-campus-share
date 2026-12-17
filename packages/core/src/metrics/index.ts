export interface EconomicsInput {
  soloStudentCostPaise: readonly number[];
  sharedStudentCostPaise: readonly number[];
  orderValuesPaise: readonly number[];
  deliveredOrders: number;
  riderTrips: number;
  deliveryCostPaise: number;
  activeStudents: number;
  windowWeeks: number;
  completedCarts: number;
  openedCarts: number;
  abandonedCarts: number;
  prepPredictions: number;
  prepAccuratePredictions: number;
  kitchenPeakOrders: number;
  kitchenAverageOrders: number;
  contributionPaise: number;
  rewardCostPaise: number;
  govPaise: number;
  customerAcquisitionCostPerStudentPaise: number;
}

const average = (values: readonly number[]): number => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
const ratio = (numerator: number, denominator: number): number => denominator === 0 ? 0 : numerator / denominator;

export function calculateEconomics(input: EconomicsInput) {
  return {
    avgStudentCostSoloPaise: average(input.soloStudentCostPaise),
    avgStudentCostSharedPaise: average(input.sharedStudentCostPaise),
    deliveryCostPerOrderPaise: ratio(input.deliveryCostPaise, input.deliveredOrders),
    ordersPerRiderTrip: ratio(input.deliveredOrders, input.riderTrips),
    ordersPerActiveStudentPerWeek: ratio(input.deliveredOrders, input.activeStudents * input.windowWeeks),
    averageOrderValuePaise: average(input.orderValuesPaise),
    cartCompletionRate: ratio(input.completedCarts, input.openedCarts),
    abandonmentRate: ratio(input.abandonedCarts, input.openedCarts),
    prepAccuracyRate: ratio(input.prepAccuratePredictions, input.prepPredictions),
    kitchenPeakToAverageRatio: ratio(input.kitchenPeakOrders, input.kitchenAverageOrders),
    contributionMarginPerOrderPaise: ratio(input.contributionPaise, input.deliveredOrders),
    rewardCostPercentOfGov: 100 * ratio(input.rewardCostPaise, input.govPaise),
    cacNeutralIncrementalFrequency: ratio(input.customerAcquisitionCostPerStudentPaise, ratio(input.contributionPaise, input.deliveredOrders)),
  };
}
