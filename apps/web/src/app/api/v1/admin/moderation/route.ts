import { prisma } from "@campus-share/db";
import { api } from "@/lib/api";
import { requireUser } from "@/lib/auth";

export const GET = api(async (request) => {
  const user = await requireUser(request, ["CAMPUS_ADMIN"]);
  const [menus, events, flags] = await Promise.all([
    prisma.messMenu.findMany({ where: { hostel: { campusId: user.campusId }, status: "PENDING", isDeleted: false }, include: { hostel: { select: { name: true } } }, orderBy: { createdAt: "asc" }, take: 100 }),
    prisma.campusEvent.findMany({ where: { campusId: user.campusId, status: "PENDING", isDeleted: false }, orderBy: { createdAt: "asc" }, take: 100 }),
    prisma.fraudFlag.findMany({ where: { status: "OPEN", user: { campusId: user.campusId } }, include: { user: { select: { name: true, email: true } } }, orderBy: { createdAt: "desc" }, take: 100 }),
  ]);
  return { menus, events, flags };
});

