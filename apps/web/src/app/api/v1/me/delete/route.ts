import { NextResponse } from "next/server";
import { prisma } from "@campus-share/db";
import { api, readJson } from "@/lib/api";
import { requireUser, SESSION_COOKIE } from "@/lib/auth";
import { AccountDeleteSchema } from "@/lib/api-contracts";

export const POST = api(async (request) => {
  const user = await requireUser(request);
  await readJson(request, AccountDeleteSchema);
  await prisma.$transaction(async (tx) => {
    const suffix = user.id.replace(/[^a-z0-9]/gi, "");
    const itemRows = await tx.cartItem.findMany({ where: { userId: user.id }, orderBy: { createdAt: "asc" }, select: { id: true, cartId: true, menuItemId: true, qty: true, notes: true } });
    const itemGroups = new Map<string, typeof itemRows>();
    for (const item of itemRows) {
      const key = `${item.cartId}:${item.menuItemId}`;
      itemGroups.set(key, [...(itemGroups.get(key) ?? []), item]);
    }
    for (const group of itemGroups.values()) {
      const keeper = group.find((item) => item.notes === "") ?? group[0];
      if (!keeper) continue;
      await tx.cartItem.deleteMany({ where: { id: { in: group.filter((item) => item.id !== keeper.id).map((item) => item.id) } } });
      await tx.cartItem.update({ where: { id: keeper.id }, data: { qty: group.reduce((sum, item) => sum + item.qty, 0), notes: "" } });
    }
    await tx.messMenu.updateMany({ where: { submittedBy: user.id }, data: { isDeleted: true, submittedBy: null } });
    await tx.campusEvent.updateMany({ where: { submittedBy: user.id }, data: { isDeleted: true, submittedBy: null } });
    await tx.messMenuVote.deleteMany({ where: { userId: user.id } });
    await tx.notification.deleteMany({ where: { userId: user.id } });
    await tx.user.update({ where: { id: user.id }, data: { name: "Deleted campus account", email: `deleted-${suffix}@example.invalid`, collegeEmail: null, phone: null, hostelId: null, verified: false, consentSignals: false, consentVersion: null, consentedAt: null, preferences: {}, notificationPrefs: {}, restaurantId: null } });
    await tx.auditLog.create({ data: { userId: user.id, entityType: "User", entityId: user.id, action: "USER_DATA_ERASURE_REQUESTED", details: { completedAt: new Date().toISOString() } } });
  });
  const response = NextResponse.json({ data: { deleted: true }, requestId: request.headers.get("x-request-id") ?? crypto.randomUUID() });
  response.headers.append("set-cookie", `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${process.env.NODE_ENV === "production" ? "; Secure" : ""}`);
  return response;
});

