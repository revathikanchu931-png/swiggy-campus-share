import { prisma } from "@campus-share/db";
import { api } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { cartResponse } from "@/lib/cart-view";

export const GET = api(async (request) => {
  const user = await requireUser(request);
  const participations = await prisma.cartParticipant.findMany({ where: { userId: user.id, cart: { order: { isNot: null } } }, include: { cart: { include: { order: true, restaurant: { select: { id: true, name: true } } } } }, orderBy: { joinedAt: "desc" }, take: 100 });
  const rows = await Promise.all(participations.map(async (entry) => {
    const view = await cartResponse(entry.cartId);
    const fee = view.fees.participants.find((participant) => participant.participantId === user.id);
    const order = entry.cart.order;
    return { cartId: entry.cartId, restaurant: entry.cart.restaurant.name, restaurantId: entry.cart.restaurant.id, order: order ? { id: order.id, status: order.status, totalPaise: order.totalPaise, placedAt: order.placedAt.toISOString(), deliveredAt: order.deliveredAt?.toISOString() ?? null, timeline: order.timeline } : null, paymentStatus: entry.paymentStatus, paidPaise: entry.paidPaise, soloReferencePaise: fee?.soloReferencePaise ?? entry.paidPaise, savedPaise: fee?.savedPaise ?? 0, items: view.items.filter((item) => item.userId === user.id).map((item) => ({ name: item.name, qty: item.qty, unitPricePaise: item.unitPricePaise })) };
  }));
  return rows;
});


