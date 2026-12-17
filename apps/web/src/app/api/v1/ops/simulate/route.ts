import { simulateSharing, DEFAULT_CONFIG, type FeeSchedule } from "@campus-share/core";
import { prisma } from "@campus-share/db";
import { api, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { DEFAULT_FEE_SCHEDULE } from "@/lib/cart-view";
import { readOpsNumber, readOpsText } from "@/lib/ops-config";
import { SharingSimulationSchema } from "@/lib/api-contracts";

export const POST = api(async (request) => {
  await requireUser(request, ["SWIGGY_OPS"]);
  const input = await readJson(request, SharingSimulationSchema);
  const history = await prisma.orderHistory.findMany({ where: { mealType: input.mealType, slotStart: { gte: new Date(Date.now() - 56 * 24 * 60 * 60_000) } }, select: { orderCount: true, averageOrderValuePaise: true } });
  const students = history.reduce((sum, row) => sum + row.orderCount, 0);
  const avgSubtotal = history.length ? Math.round(history.reduce((sum, row) => sum + row.averageOrderValuePaise, 0) / history.length) : 20000;
  const peak = history.reduce((value, row) => Math.max(value, row.orderCount), 0);
  const average = history.length ? students / history.length : 0;
  const feeStrategy = await readOpsText("FEE_SPLIT_STRATEGY", DEFAULT_FEE_SCHEDULE.strategy);
  const strategy: FeeSchedule["strategy"] = feeStrategy === "EQUAL" || feeStrategy === "HYBRID" || feeStrategy === "PROPORTIONAL_TO_SUBTOTAL" ? feeStrategy : DEFAULT_CONFIG.feeSplitStrategy;
  const fees = { ...DEFAULT_FEE_SCHEDULE, strategy };
  const riderCostPerTripPaise = await readOpsNumber("RIDER_COST_PER_TRIP_PAISE", 3500);
  return { input: { ...input, students, avgSubtotalPaise: avgSubtotal }, result: simulateSharing({ students, sharedParticipationPercent: input.sharedParticipationPercent, participantsPerCart: input.participantsPerCart, itemSubtotalPerStudentPaise: avgSubtotal, riderCostPerTripPaise, fees, peakOrderCount: peak, averageSlotOrderCount: average }) };
});

