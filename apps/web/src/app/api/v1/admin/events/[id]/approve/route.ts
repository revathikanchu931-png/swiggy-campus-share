import { prisma } from "@campus-share/db";
import { api, ApiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { awardConfiguredReward } from "@/lib/rewards";

export const POST = api<{ params: { id: string } }>(async (request, { params }) => {
  const user = await requireUser(request, ["CAMPUS_ADMIN"]);
  const event = await prisma.$transaction(async (tx) => {
    const pending = await tx.campusEvent.findUnique({ where: { id: params.id } });
    if (!pending || pending.isDeleted) throw new ApiError(404, "EVENT_NOT_FOUND", "This event is unavailable");
    if (pending.campusId !== user.campusId) throw new ApiError(403, "EVENT_ACCESS_DENIED", "This event belongs to another campus");
    if (pending.status !== "PENDING") throw new ApiError(409, "EVENT_NOT_PENDING", "This event has already been reviewed");
    const approved = await tx.campusEvent.update({ where: { id: pending.id }, data: { status: "VERIFIED" } });
    if (pending.submittedBy) {
      await awardConfiguredReward(tx, pending.submittedBy, "EVENT_VERIFIED", `event:${pending.id}:submitter`, "Campus event verified by admin", pending.id, new Date(), true);
      await awardConfiguredReward(tx, pending.submittedBy, "FIRST_SIGNAL_BONUS", `first-signal:${pending.submittedBy}:${new Date().toISOString().slice(0, 10)}`, "First verified campus signal today", pending.id, new Date(), true);
    }
    await tx.auditLog.create({ data: { userId: user.id, entityType: "CampusEvent", entityId: pending.id, action: "CAMPUS_EVENT_APPROVED", details: { submittedBy: pending.submittedBy } } });
    return approved;
  });
  return { id: event.id, status: event.status };
});

