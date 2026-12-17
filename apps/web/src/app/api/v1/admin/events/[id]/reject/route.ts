import { prisma } from "@campus-share/db";
import { api, ApiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";

export const POST = api<{ params: { id: string } }>(async (request, { params }) => {
  const user = await requireUser(request, ["CAMPUS_ADMIN"]);
  const result = await prisma.$transaction(async (tx) => {
    const event = await tx.campusEvent.findUnique({ where: { id: params.id } });
    if (!event || event.isDeleted) throw new ApiError(404, "EVENT_NOT_FOUND", "This event is unavailable");
    if (event.campusId !== user.campusId) throw new ApiError(403, "EVENT_ACCESS_DENIED", "This event belongs to another campus");
    if (event.status !== "PENDING") throw new ApiError(409, "EVENT_NOT_PENDING", "Only pending events can be rejected");
    const updated = await tx.campusEvent.update({ where: { id: event.id }, data: { status: "REJECTED", isDeleted: true } });
    await tx.auditLog.create({ data: { userId: user.id, entityType: "CampusEvent", entityId: event.id, action: "CAMPUS_EVENT_REJECTED", details: { submittedBy: event.submittedBy } } });
    return updated;
  });
  return { id: result.id, status: result.status };
});

