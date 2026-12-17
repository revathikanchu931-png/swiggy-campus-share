import { prisma } from "@campus-share/db";
import { api, ApiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { awardConfiguredReward } from "@/lib/rewards";

export const POST = api<{ params: { id: string } }>(async (request, { params }) => {
  const user = await requireUser(request, ["CAMPUS_ADMIN"]);
  const menu = await prisma.$transaction(async (tx) => {
    const pending = await tx.messMenu.findUnique({ where: { id: params.id }, include: { hostel: { select: { campusId: true } } } });
    if (!pending || pending.isDeleted) throw new ApiError(404, "MENU_NOT_FOUND", "This menu is unavailable");
    if (pending.hostel.campusId !== user.campusId) throw new ApiError(403, "MENU_ACCESS_DENIED", "This menu belongs to another campus");
    if (pending.status !== "PENDING") throw new ApiError(409, "MENU_NOT_PENDING", "This menu has already been reviewed");
    const approved = await tx.messMenu.update({ where: { id: pending.id }, data: { status: "VERIFIED", consensus: { adminApproved: true, approvedBy: user.id } } });
    if (pending.submittedBy) {
      await awardConfiguredReward(tx, pending.submittedBy, "MESS_MENU_VERIFIED", `mess-menu:${pending.id}:submitter`, "Mess menu verified by campus admin", pending.id, new Date(), true);
      await awardConfiguredReward(tx, pending.submittedBy, "FIRST_SIGNAL_BONUS", `first-signal:${pending.submittedBy}:${new Date().toISOString().slice(0, 10)}`, "First verified campus signal today", pending.id, new Date(), true);
    }
    await tx.auditLog.create({ data: { userId: user.id, entityType: "MessMenu", entityId: pending.id, action: "MESS_MENU_APPROVED", details: { submittedBy: pending.submittedBy } } });
    return approved;
  });
  return { id: menu.id, status: menu.status };
});

