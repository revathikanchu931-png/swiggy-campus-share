import { prisma } from "@campus-share/db";
import { api, ApiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";

export const GET = api(async (request) => {
  const user = await requireUser(request, ["RESTAURANT"]);
  if (!user.restaurantId) throw new ApiError(409, "RESTAURANT_NOT_LINKED", "This partner account is not linked to a restaurant");
  const [restaurant, prep, incoming, batches, history] = await Promise.all([
    prisma.restaurant.findUnique({ where: { id: user.restaurantId } }),
    prisma.preprepSignal.findMany({ where: { restaurantId: user.restaurantId, forecastWindow: { gte: new Date(Date.now() - 2 * 60 * 60_000) } }, include: { item: { select: { name: true, category: true } } }, orderBy: { forecastWindow: "asc" }, take: 100 }),
    prisma.sharedCart.findMany({ where: { restaurantId: user.restaurantId, status: { in: ["LOCKED", "PLACED", "PREPARING"] } }, include: { hostel: { select: { name: true, dropPointLabel: true } }, participants: { select: { userId: true, paymentStatus: true } }, order: true }, orderBy: { lockedAt: "asc" }, take: 100 }),
    prisma.batch.findMany({ where: { restaurantId: user.restaurantId, status: { in: ["PLANNED", "ACCEPTED"] } }, include: { carts: { select: { id: true, status: true } } }, orderBy: { windowStart: "asc" }, take: 50 }),
    prisma.preprepSignal.findMany({ where: { restaurantId: user.restaurantId, actualQty: { not: null } }, select: { qty: true, actualQty: true } }),
  ]);
  if (!restaurant) throw new ApiError(404, "RESTAURANT_NOT_FOUND", "This partner restaurant is unavailable");
  const accuracy = history.length ? history.filter((signal) => signal.actualQty !== null && Math.abs(signal.qty - signal.actualQty) <= Math.max(1, signal.actualQty * 0.2)).length / history.length : null;
  return { restaurant: { id: restaurant.id, name: restaurant.name, capacityPerSlot: restaurant.capacityPerSlot }, prepAccuracy: accuracy, preprep: prep.map((signal) => ({ id: signal.id, itemId: signal.itemId, itemName: signal.item.name, category: signal.item.category, qty: signal.qty, confidence: signal.confidence, window: signal.forecastWindow.toISOString(), status: signal.status, advisory: true })), incoming: incoming.map((cart) => ({ id: cart.id, status: cart.status, lockedAt: cart.lockedAt?.toISOString() ?? null, hostel: cart.hostel, participantCount: cart.participants.length, paidParticipants: cart.participants.filter((participant) => participant.paymentStatus === "PAID").length, order: cart.order ? { id: cart.order.id, status: cart.order.status, totalPaise: cart.order.totalPaise } : null })), batches };
});

