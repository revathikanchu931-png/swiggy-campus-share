import { allocateLargestRemainder } from "./allocate.js";
import type { FeeCalculation, FeeSchedule, ParticipantItems } from "./types.js";

const assertPaise = (value: number, name: string): void => {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(`${name} must be a non-negative integer paise value`);
};

interface BaseTotals {
  subtotalPaise: number;
  deliveryPaise: number;
  packagingPaise: number;
  platformPaise: number;
  taxPaise: number;
  discountPaise: number;
}

function computeBaseTotals(items: readonly ParticipantItems[], schedule: FeeSchedule): BaseTotals {
  if (items.length === 0) throw new RangeError("at least one participant is required");
  const ids = items.map((person) => person.participantId);
  if (new Set(ids).size !== ids.length) throw new RangeError("participant IDs must be unique");
  for (const person of items) for (const item of person.items) {
    assertPaise(item.unitPricePaise, "unitPricePaise");
    if (!Number.isSafeInteger(item.quantity) || item.quantity <= 0) throw new RangeError("quantity must be a positive integer");
  }
  if (items.some((person) => person.rewardPoints !== undefined && (!Number.isSafeInteger(person.rewardPoints) || person.rewardPoints < 0))) throw new RangeError("reward points must be a non-negative integer");
  const subtotals = items.map((person) => person.items.reduce((sum, item) => sum + item.unitPricePaise * item.quantity, 0));
  const subtotalPaise = subtotals.reduce((sum, value) => sum + value, 0);
  const deliveryPaise = Math.round((schedule.deliveryBasePaise + schedule.distanceBandPaise) * schedule.surgeBasisPoints / 10_000);
  const rawPackaging = items.flatMap((person) => person.items.map((item) => (schedule.packagingByCategoryPaise[item.category] ?? 0) * item.quantity)).reduce((sum, value) => sum + value, 0);
  const packagingPaise = Math.floor(rawPackaging * (10_000 - schedule.consolidatedPackagingDiscountBasisPoints) / 10_000);
  const platformPaise = schedule.platformFeePaise;
  const taxablePaise = subtotalPaise + deliveryPaise + packagingPaise + platformPaise;
  const taxPaise = Math.round(taxablePaise * schedule.gstBasisPoints / 10_000);
  const beforeDiscount = taxablePaise + taxPaise;
  const discountPaise = Math.min(schedule.discountPaise, beforeDiscount);
  return { subtotalPaise, deliveryPaise, packagingPaise, platformPaise, taxPaise, discountPaise };
}

function calculateOne(items: readonly ParticipantItems[], schedule: FeeSchedule, includeSavings = true): FeeCalculation {
  const totals = computeBaseTotals(items, schedule);
  const ids = items.map((person) => person.participantId);
  const subtotals = items.map((person) => person.items.reduce((sum, item) => sum + item.unitPricePaise * item.quantity, 0));
  const equalWeights = items.map(() => 1);
  const proportional = subtotals;
  const split = (amount: number): number[] => {
    if (schedule.strategy === "EQUAL") return allocateLargestRemainder(amount, equalWeights, ids);
    if (schedule.strategy === "PROPORTIONAL_TO_SUBTOTAL") return allocateLargestRemainder(amount, proportional, ids);
    const equalPart = Math.floor(amount / 2);
    const proportionalPart = amount - equalPart;
    const equalShares = allocateLargestRemainder(equalPart, equalWeights, ids);
    const proportionalShares = allocateLargestRemainder(proportionalPart, proportional, ids);
    return equalShares.map((share, index) => share + (proportionalShares[index] ?? 0));
  };
  const deliveryShares = split(totals.deliveryPaise);
  const packageShares = split(totals.packagingPaise);
  const platformShares = split(totals.platformPaise);
  const taxShares = split(totals.taxPaise);
  const grossShares = items.map((_, index) => (subtotals[index] ?? 0) + (deliveryShares[index] ?? 0) + (packageShares[index] ?? 0) + (platformShares[index] ?? 0) + (taxShares[index] ?? 0));
  const discountShares = allocateLargestRemainder(totals.discountPaise, grossShares, ids);
  const rewardBasis = grossShares.map((gross, index) => Math.max(0, gross - (discountShares[index] ?? 0)));
  const rewardShares = items.map((person, index) => {
    if (schedule.pointsToPaise === 0) return 0;
    const requestedPoints = person.rewardPoints ?? 0;
    const capPoints = Math.floor((rewardBasis[index] ?? 0) * schedule.rewardCapPercent / 100 / schedule.pointsToPaise);
    return Math.min(requestedPoints, capPoints) * schedule.pointsToPaise;
  });
  const participants = items.map((person, index) => {
    const personSubtotal = subtotals[index] ?? 0;
    const solo = includeSavings ? calculateOne([person], { ...schedule, strategy: "PROPORTIONAL_TO_SUBTOTAL" }, false) : null;
    const deliveryPaise = deliveryShares[index] ?? 0;
    const packagingPaise = packageShares[index] ?? 0;
    const platformPaise = platformShares[index] ?? 0;
    const taxPaise = taxShares[index] ?? 0;
    const discountPaise = discountShares[index] ?? 0;
    const rewardPaise = rewardShares[index] ?? 0;
    const totalPaise = Math.max(0, personSubtotal + deliveryPaise + packagingPaise + platformPaise + taxPaise - discountPaise - rewardPaise);
    return {
      participantId: person.participantId,
      subtotalPaise: personSubtotal,
      deliveryPaise,
      packagingPaise,
      platformPaise,
      taxPaise,
      discountPaise,
      rewardPaise,
      totalPaise,
      soloReferencePaise: solo?.participants[0]?.totalPaise ?? totalPaise,
      savedPaise: Math.max(0, (solo?.participants[0]?.totalPaise ?? totalPaise) - totalPaise),
    };
  });
  const rewardPaise = participants.reduce((sum, person) => sum + person.rewardPaise, 0);
  return { ...totals, rewardPaise, totalPaise: participants.reduce((sum, person) => sum + person.totalPaise, 0), participants };
}

export function calculateSharedFees(participants: readonly ParticipantItems[], schedule: FeeSchedule): FeeCalculation {
  assertPaise(schedule.deliveryBasePaise, "deliveryBasePaise");
  assertPaise(schedule.distanceBandPaise, "distanceBandPaise");
  assertPaise(schedule.platformFeePaise, "platformFeePaise");
  assertPaise(schedule.discountPaise, "discountPaise");
  assertPaise(schedule.pointsToPaise, "pointsToPaise");
  for (const [category, amount] of Object.entries(schedule.packagingByCategoryPaise)) assertPaise(amount, `packagingByCategoryPaise.${category}`);
  if (![schedule.surgeBasisPoints, schedule.gstBasisPoints, schedule.rewardCapPercent, schedule.consolidatedPackagingDiscountBasisPoints].every(Number.isInteger) || schedule.surgeBasisPoints < 0 || schedule.gstBasisPoints < 0 || schedule.rewardCapPercent < 0 || schedule.rewardCapPercent > 100 || schedule.consolidatedPackagingDiscountBasisPoints < 0 || schedule.consolidatedPackagingDiscountBasisPoints > 10_000) {
    throw new RangeError("basis-point rates and reward cap are outside supported ranges");
  }
  return calculateOne(participants, schedule);
}
