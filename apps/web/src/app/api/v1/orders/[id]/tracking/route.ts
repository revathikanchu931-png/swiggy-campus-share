import { prisma } from "@campus-share/db";
import { api, ApiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { advanceOrderTrackingForOrder } from "@/lib/jobs";

export const GET = api<{ params: { id: string } }>(async (request, { params }) => {
  const user = await requireUser(request);
  const order = await prisma.order.findUnique({ where: { id: params.id }, include: { cart: { include: { participants: { select: { userId: true } }, hostel: { select: { campusId: true } } } } } });
  if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "This order could not be found");
  if (order.cart.hostel.campusId !== user.campusId || !order.cart.participants.some((participant) => participant.userId === user.id)) throw new ApiError(403, "ORDER_ACCESS_DENIED", "You are not a participant in this order");
  await advanceOrderTrackingForOrder(order.id);
  const refreshed = await prisma.order.findUnique({ where: { id: order.id }, select: { id: true, status: true, timeline: true, deliveredAt: true, batchId: true } });
  if (!refreshed) throw new ApiError(404, "ORDER_NOT_FOUND", "This order could not be found");
  const timeline = Array.isArray(refreshed.timeline) ? refreshed.timeline.map((entry) => {
    if (typeof entry !== "object" || entry === null || !("status" in entry) || !("at" in entry)) return null;
    return { status: String(entry.status), at: String(entry.at) };
  }).filter((entry): entry is { status: string; at: string } => entry !== null) : [];
  return { orderId: refreshed.id, status: refreshed.status, timeline, deliveredAt: refreshed.deliveredAt?.toISOString() ?? null, batchId: refreshed.batchId };
});

