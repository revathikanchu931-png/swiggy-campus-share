import { prisma } from "@campus-share/db";
import { api, ApiError, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { AdminHostelUpdateSchema } from "@/lib/api-contracts";

export const PATCH = api<{ params: { id: string } }>(async (request, { params }) => {
  const user = await requireUser(request, ["CAMPUS_ADMIN"]);
  const input = await readJson(request, AdminHostelUpdateSchema);
  const hostel = await prisma.hostel.findFirst({ where: { id: params.id, campusId: user.campusId } });
  if (!hostel) throw new ApiError(404, "HOSTEL_NOT_FOUND", "This hostel is outside your campus");
  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.hostel.update({ where: { id: hostel.id }, data: { ...(input.gateCurfewTime !== undefined ? { gateCurfewTime: input.gateCurfewTime } : {}), ...(input.dropPointLabel !== undefined ? { dropPointLabel: input.dropPointLabel } : {}) } });
    await tx.auditLog.create({ data: { userId: user.id, entityType: "Hostel", entityId: hostel.id, action: "HOSTEL_SETTINGS_UPDATED", details: input } });
    return saved;
  });
  return { id: updated.id, name: updated.name, gateCurfewTime: updated.gateCurfewTime, dropPointLabel: updated.dropPointLabel };
});

