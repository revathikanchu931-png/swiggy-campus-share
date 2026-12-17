import { prisma } from "@campus-share/db";
import { api, ApiError, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { OnboardingSchema } from "@/lib/api-contracts";

export const GET = api(async (request) => requireUser(request));

export const PATCH = api(async (request) => {
  const user = await requireUser(request);
  const input = await readJson(request, OnboardingSchema);
  if (input.campusId !== user.campusId) throw new ApiError(403, "CAMPUS_MISMATCH", "Choose a hostel from your verified campus");
  const hostel = await prisma.hostel.findFirst({ where: { id: input.hostelId, campusId: user.campusId } });
  if (!hostel) throw new ApiError(400, "INVALID_HOSTEL", "The hostel is not part of your verified campus");
  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.user.update({ where: { id: user.id }, data: { hostelId: hostel.id, preferences: input.preferences, consentSignals: input.consentSignals, consentVersion: input.consentSignals ? "campus-signals-v1" : null, consentedAt: input.consentSignals ? now : null } });
    await tx.auditLog.create({ data: { userId: user.id, entityType: "User", entityId: user.id, action: "ONBOARDING_UPDATED", details: { hostelId: hostel.id, consentSignals: input.consentSignals, consentVersion: input.consentSignals ? "campus-signals-v1" : null } } });
    return saved;
  });
  return { id: updated.id, campusId: updated.campusId, hostelId: updated.hostelId, consentSignals: updated.consentSignals, preferences: updated.preferences };
});

