import { prisma } from "@campus-share/db";
import { DEFAULT_CONFIG } from "@campus-share/core";
import { api } from "@/lib/api";
import { requireUser } from "@/lib/auth";

export const GET = api(async (request) => {
  const user = await requireUser(request);
  const [ledger, rules, balance] = await Promise.all([
    prisma.rewardLedger.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.rewardRule.findMany({ where: { enabled: true }, orderBy: { key: "asc" } }),
    prisma.rewardLedger.aggregate({ where: { userId: user.id }, _sum: { points: true } }),
  ]);
  return { balance: balance._sum.points ?? 0, ledger: ledger.map((entry) => ({ ...entry, createdAt: entry.createdAt.toISOString() })), rules, pointsToPaise: DEFAULT_CONFIG.pointsToPaise, maxRedemptionPercent: DEFAULT_CONFIG.rewardRedeemCapPercent };
});

