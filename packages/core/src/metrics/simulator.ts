import { calculateSharedFees } from "../fees/calculate.js";
import type { FeeSchedule } from "../fees/types.js";

export interface SharingSimulationInput {
  students: number;
  sharedParticipationPercent: number;
  participantsPerCart: number;
  itemSubtotalPerStudentPaise: number;
  riderCostPerTripPaise: number;
  fees: FeeSchedule;
  peakOrderCount: number;
  averageSlotOrderCount: number;
}

export interface SharingSimulationResult {
  students: number;
  soloTrips: number;
  sharedCarts: number;
  sharedStudents: number;
  riderTripsAfterSharing: number;
  ordersPerRiderTrip: number;
  averageStudentCostSoloPaise: number;
  averageStudentCostSharedPaise: number;
  studentSavingsTotalPaise: number;
  riderCostSavedPaise: number;
  kitchenPeakToAverageBefore: number;
  kitchenPeakToAverageAfter: number;
}

export function simulateSharing(input: SharingSimulationInput): SharingSimulationResult {
  if (!Number.isInteger(input.students) || input.students < 0 || !Number.isInteger(input.participantsPerCart) || input.participantsPerCart < 2 || !Number.isFinite(input.sharedParticipationPercent) || input.sharedParticipationPercent < 0 || input.sharedParticipationPercent > 100) throw new RangeError("simulation population, group size, or sharing percentage is invalid");
  if (!Number.isSafeInteger(input.itemSubtotalPerStudentPaise) || input.itemSubtotalPerStudentPaise < 0 || !Number.isSafeInteger(input.riderCostPerTripPaise) || input.riderCostPerTripPaise < 0) throw new RangeError("simulation monetary inputs must be non-negative integer paise");
  const participating = Math.floor(input.students * input.sharedParticipationPercent / 100);
  const sharedCarts = Math.floor(participating / input.participantsPerCart);
  const sharedStudents = sharedCarts * input.participantsPerCart;
  const soloTrips = input.students - sharedStudents;
  const riderTripsAfterSharing = soloTrips + sharedCarts;
  const solo = calculateSharedFees([{ participantId: "solo", items: [{ itemId: "menu-item", category: "MEAL", quantity: 1, unitPricePaise: input.itemSubtotalPerStudentPaise }] }], input.fees).participants[0]?.totalPaise ?? 0;
  const sharedParticipants = Array.from({ length: input.participantsPerCart }, (_, index) => ({ participantId: `participant-${index}`, items: [{ itemId: "menu-item", category: "MEAL", quantity: 1, unitPricePaise: input.itemSubtotalPerStudentPaise }] }));
  const shared = calculateSharedFees(sharedParticipants, input.fees);
  const sharedAverage = shared.totalPaise / input.participantsPerCart;
  const averageStudentCostSharedPaise = Math.round((soloTrips * solo + sharedStudents * sharedAverage) / Math.max(1, input.students));
  const averageStudentCostSoloPaise = solo;
  const baselinePeakRatio = input.averageSlotOrderCount > 0 ? input.peakOrderCount / input.averageSlotOrderCount : 0;
  const smoothing = input.students === 0 ? 1 : riderTripsAfterSharing / input.students;
  return {
    students: input.students,
    soloTrips,
    sharedCarts,
    sharedStudents,
    riderTripsAfterSharing,
    ordersPerRiderTrip: riderTripsAfterSharing > 0 ? input.students / riderTripsAfterSharing : 0,
    averageStudentCostSoloPaise,
    averageStudentCostSharedPaise,
    studentSavingsTotalPaise: Math.max(0, Math.round((solo - averageStudentCostSharedPaise) * input.students)),
    riderCostSavedPaise: (input.students - riderTripsAfterSharing) * input.riderCostPerTripPaise,
    kitchenPeakToAverageBefore: baselinePeakRatio,
    kitchenPeakToAverageAfter: baselinePeakRatio * smoothing,
  };
}
