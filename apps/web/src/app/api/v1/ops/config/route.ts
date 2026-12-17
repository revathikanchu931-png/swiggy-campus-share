import { prisma } from "@campus-share/db";
import { api, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { readAllOpsConfig } from "@/lib/ops-config";
import { OpsConfigSchema } from "@/lib/api-contracts";

export const GET = api(async (request) => {
  await requireUser(request, ["SWIGGY_OPS"]);
  return readAllOpsConfig();
});

export const PATCH = api(async (request) => {
  const user = await requireUser(request, ["SWIGGY_OPS"]);
  const input = await readJson(request, OpsConfigSchema);
  await prisma.$transaction(async (tx) => {
    for (const [key, value] of Object.entries(input)) {
      if (value === undefined) continue;
      await tx.opsConfig.upsert({ where: { key }, update: { value }, create: { key, value } });
    }
    await tx.auditLog.create({ data: { userId: user.id, entityType: "OpsConfig", entityId: "global", action: "OPS_CONFIG_UPDATED", details: input } });
  });
  return readAllOpsConfig();
});

