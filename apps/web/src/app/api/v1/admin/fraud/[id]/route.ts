import { prisma } from "@campus-share/db";
import { api, ApiError, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { AdminFraudReviewSchema } from "@/lib/api-contracts";

export const PATCH = api<{ params: { id: string } }>(async (request, { params }) => {
  const user = await requireUser(request, ["CAMPUS_ADMIN"]);
  const input = await readJson(request, AdminFraudReviewSchema);
  const result = await prisma.$transaction(async (tx) => {
    const flag = await tx.fraudFlag.findUnique({ where: { id: params.id }, include: { user: { select: { campusId: true } } } });
    if (!flag || !flag.user || flag.user.campusId !== user.campusId) throw new ApiError(404, "FLAG_NOT_FOUND", "This moderation flag is unavailable");
    if (flag.status !== "OPEN") throw new ApiError(409, "FLAG_ALREADY_REVIEWED", "This flag has already been reviewed");
    const updated = await tx.fraudFlag.update({ where: { id: flag.id }, data: { status: input.status } });
    await tx.auditLog.create({ data: { userId: user.id, entityType: "FraudFlag", entityId: flag.id, action: "FRAUD_FLAG_REVIEWED", details: { status: input.status } } });
    return updated;
  });
  return { id: result.id, status: result.status };
});

