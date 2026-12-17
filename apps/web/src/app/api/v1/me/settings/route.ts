import { prisma } from "@campus-share/db";
import { api, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { SettingsSchema } from "@/lib/api-contracts";

export const GET = api(async (request) => {
  const user = await requireUser(request);
  const profile = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { consentSignals: true, consentVersion: true, consentedAt: true, preferences: true, notificationPrefs: true } });
  return { ...profile, consentedAt: profile.consentedAt?.toISOString() ?? null };
});

export const PATCH = api(async (request) => {
  const user = await requireUser(request);
  const input = await readJson(request, SettingsSchema);
  const existing = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { consentSignals: true, notificationPrefs: true, preferences: true } });
  const consentSignals = input.consentSignals ?? existing.consentSignals;
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({ where: { id: user.id }, data: {
      consentSignals,
      ...(input.consentSignals !== undefined ? { consentVersion: consentSignals ? "campus-signals-v1" : null, consentedAt: consentSignals ? new Date() : null } : {}),
      ...(input.preferences ? { preferences: input.preferences } : {}),
      ...(input.notifications ? { notificationPrefs: input.notifications } : {}),
    } });
    if (input.consentSignals !== undefined && input.consentSignals !== existing.consentSignals) {
      await tx.auditLog.create({ data: { userId: user.id, entityType: "User", entityId: user.id, action: consentSignals ? "SIGNAL_CONSENT_GRANTED" : "SIGNAL_CONSENT_WITHDRAWN", details: { version: "campus-signals-v1", at: new Date().toISOString() } } });
    }
    return updated;
  });
  return { consentSignals: result.consentSignals, consentVersion: result.consentVersion, consentedAt: result.consentedAt?.toISOString() ?? null, preferences: result.preferences, notificationPrefs: result.notificationPrefs };
});

