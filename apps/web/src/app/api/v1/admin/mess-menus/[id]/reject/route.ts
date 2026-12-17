import { prisma } from "@campus-share/db";
import { api, ApiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";

export const POST = api<{ params: { id: string } }>(async (request, { params }) => {
  const user = await requireUser(request, ["CAMPUS_ADMIN"]);
  const result = await prisma.$transaction(async (tx) => {
    const menu = await tx.messMenu.findUnique({ where: { id: params.id }, include: { hostel: { select: { campusId: true } } } });
    if (!menu || menu.isDeleted) throw new ApiError(404, "MENU_NOT_FOUND", "This menu is unavailable");
    if (menu.hostel.campusId !== user.campusId) throw new ApiError(403, "MENU_ACCESS_DENIED", "This menu belongs to another campus");
    if (menu.status !== "PENDING") throw new ApiError(409, "MENU_NOT_PENDING", "Only pending menus can be rejected");
    const updated = await tx.messMenu.update({ where: { id: menu.id }, data: { status: "REJECTED", isDeleted: true } });
    await tx.auditLog.create({ data: { userId: user.id, entityType: "MessMenu", entityId: menu.id, action: "MESS_MENU_REJECTED", details: { submittedBy: menu.submittedBy } } });
    return updated;
  });
  return { id: result.id, status: result.status };
});

