import type { Prisma } from "@campus-share/db";

const utcDayStart = (now: Date): Date => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
const utcWeekStart = (now: Date): Date => {
  const start = utcDayStart(now);
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  return start;
};

export async function awardConfiguredReward(
  tx: Prisma.TransactionClient,
  userId: string,
  ruleKey: string,
  idempotencyKey: string,
  reason: string,
  refId: string,
  now = new Date(),
  requireSignalConsent = false,
): Promise<number> {
  const existing = await tx.rewardLedger.findUnique({ where: { idempotencyKey }, select: { id: true } });
  if (existing) return 0;
  const [rule, user] = await Promise.all([
    tx.rewardRule.findUnique({ where: { key: ruleKey } }),
    tx.user.findUnique({ where: { id: userId }, select: { verified: true, trustScore: true, consentSignals: true, role: true } }),
  ]);
  if (!rule?.enabled || !user?.verified || user.role !== "STUDENT" || user.trustScore < 20 || (requireSignalConsent && !user.consentSignals)) return 0;
  const startOfDay = utcDayStart(now);
  const startOfWeek = utcWeekStart(now);
  const [daily, weekly] = await Promise.all([
    tx.rewardLedger.aggregate({ where: { userId, type: ruleKey, points: { gt: 0 }, createdAt: { gte: startOfDay } }, _sum: { points: true } }),
    tx.rewardLedger.aggregate({ where: { userId, type: ruleKey, points: { gt: 0 }, createdAt: { gte: startOfWeek } }, _sum: { points: true } }),
  ]);
  const points = Math.max(0, Math.min(rule.points, rule.dailyCap - (daily._sum.points ?? 0), rule.weeklyCap - (weekly._sum.points ?? 0)));
  if (points === 0) return 0;
  await tx.rewardLedger.create({ data: { userId, type: ruleKey, points, reason, refId, idempotencyKey, createdAt: now } });
  return points;
}

