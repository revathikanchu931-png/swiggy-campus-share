import { z } from "zod";
import { calculateSharedFees, DEFAULT_CONFIG, type FeeSchedule, type ParticipantItems } from "@campus-share/core";
import { prisma } from "@campus-share/db";
import { ApiError } from "./api";

export const FeeScheduleSchema = z.object({
  deliveryBasePaise: z.number().int().nonnegative(),
  distanceBandPaise: z.number().int().nonnegative(),
  surgeBasisPoints: z.number().int().nonnegative(),
  packagingByCategoryPaise: z.record(z.number().int().nonnegative()),
  consolidatedPackagingDiscountBasisPoints: z.number().int().min(0).max(10000),
  platformFeePaise: z.number().int().nonnegative(),
  gstBasisPoints: z.number().int().nonnegative(),
  discountPaise: z.number().int().nonnegative(),
  pointsToPaise: z.number().int().nonnegative(),
  rewardCapPercent: z.number().int().min(0).max(100),
  strategy: z.enum(["EQUAL", "PROPORTIONAL_TO_SUBTOTAL", "HYBRID"]),
});

export const DEFAULT_FEE_SCHEDULE: FeeSchedule = {
  deliveryBasePaise: DEFAULT_CONFIG.feeDeliveryBasePaise,
  distanceBandPaise: DEFAULT_CONFIG.feeDistanceBandPaise,
  surgeBasisPoints: DEFAULT_CONFIG.feeSurgeBasisPoints,
  packagingByCategoryPaise: { ...DEFAULT_CONFIG.feePackagingByCategoryPaise },
  consolidatedPackagingDiscountBasisPoints: DEFAULT_CONFIG.feeConsolidatedPackagingDiscountBasisPoints,
  platformFeePaise: DEFAULT_CONFIG.feePlatformPaise,
  gstBasisPoints: DEFAULT_CONFIG.feeGstBasisPoints,
  discountPaise: 0,
  pointsToPaise: DEFAULT_CONFIG.pointsToPaise,
  rewardCapPercent: DEFAULT_CONFIG.rewardRedeemCapPercent,
  strategy: DEFAULT_CONFIG.feeSplitStrategy,
};

export async function getCartRecord(id: string) {
  return prisma.sharedCart.findUnique({
    where: { id },
    include: {
      restaurant: { select: { id: true, name: true, etaMinutes: true } },
      hostel: { select: { campusId: true, name: true } },
      host: { select: { id: true, name: true } },
      items: { include: { user: { select: { id: true, name: true } }, menuItem: true }, orderBy: { createdAt: "asc" } },
      participants: { include: { user: { select: { id: true, name: true } } }, orderBy: { joinedAt: "asc" } },
      order: true,
      batch: { select: { id: true, riderRef: true, status: true, metrics: true } },
    },
  });
}

export async function cartResponse(id: string) {
  const cart = await getCartRecord(id);
  if (!cart) throw new ApiError(404, "CART_NOT_FOUND", "This shared cart no longer exists");
  const scheduleResult = FeeScheduleSchema.safeParse(cart.feeSnapshot);
  const schedule = scheduleResult.success ? scheduleResult.data : DEFAULT_FEE_SCHEDULE;
  const people: ParticipantItems[] = cart.participants.filter((participant) => participant.paymentStatus !== "FAILED" && participant.paymentStatus !== "REFUNDED").map((participant) => ({
    participantId: participant.userId,
    rewardPoints: participant.rewardPointsRequested,
    items: cart.items.filter((item) => item.userId === participant.userId).map((item) => ({ itemId: item.menuItemId, category: item.menuItem.category, quantity: item.qty, unitPricePaise: item.menuItem.pricePaise })),
  }));
  const fees = calculateSharedFees(people.length > 0 ? people : [{ participantId: cart.hostUserId, items: [] }], schedule);
  return {
    id: cart.id,
    status: cart.status,
    version: cart.version,
    opensAt: cart.opensAt?.toISOString() ?? null,
    closesAt: cart.closesAt?.toISOString() ?? null,
    paymentDeadline: cart.paymentDeadline?.toISOString() ?? null,
    minParticipants: cart.minParticipants,
    minSubtotalPaise: cart.minSubtotalPaise,
    hostUserId: cart.hostUserId,
    extendedAt: cart.extendedAt?.toISOString() ?? null,
    dropPoint: cart.dropPoint,
    hostelId: cart.hostelId,
    restaurant: cart.restaurant,
    host: cart.host,
    participants: cart.participants.map((participant) => ({ id: participant.userId, name: participant.user.name, joinedAt: participant.joinedAt.toISOString(), paymentStatus: participant.paymentStatus, paidPaise: participant.paidPaise })),
    items: cart.items.map((item) => ({ id: item.id, userId: item.userId, userName: item.user.name, menuItemId: item.menuItemId, name: item.menuItem.name, qty: item.qty, unitPricePaise: item.menuItem.pricePaise, category: item.menuItem.category, notes: item.notes })),
    fees,
    feeSchedule: schedule,
    order: cart.order ? { id: cart.order.id, status: cart.order.status, mockSwiggyRef: cart.order.mockSwiggyRef, totalPaise: cart.order.totalPaise, timeline: cart.order.timeline } : null,
    batch: cart.batch,
  };
}

