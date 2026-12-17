import { prisma } from "@campus-share/db";
import { api, ApiError, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { PreprepAccuracySchema } from "@/lib/api-contracts";

export const POST = api<{ params: { id: string } }>(async (request, { params }) => {
  const user = await requireUser(request, ["RESTAURANT"]);
  if (!user.restaurantId) throw new ApiError(409, "RESTAURANT_NOT_LINKED", "This partner account is not linked to a restaurant");
  const input = await readJson(request, PreprepAccuracySchema);
  const signal = await prisma.preprepSignal.findFirst({ where: { id: params.id, restaurantId: user.restaurantId } });
  if (!signal) throw new ApiError(404, "PREPREP_NOT_FOUND", "This advisory is not available to this restaurant");
  const updated = await prisma.preprepSignal.update({ where: { id: signal.id }, data: { actualQty: input.actualQty, status: "REPORTED" } });
  return { id: updated.id, predictedQty: updated.qty, actualQty: updated.actualQty, status: updated.status };
});

