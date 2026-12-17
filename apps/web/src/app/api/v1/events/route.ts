import { prisma } from "@campus-share/db";
import { api, ApiError, rateLimit, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { CampusEventSubmitSchema } from "@/lib/api-contracts";

export const GET = api(async (request) => {
  const user = await requireUser(request);
  const events = await prisma.campusEvent.findMany({ where: { campusId: user.campusId, isDeleted: false, startsAt: { gte: new Date(Date.now() - 24 * 60 * 60_000) }, OR: [{ hostelScope: null }, ...(user.hostelId ? [{ hostelScope: user.hostelId }] : [])] }, orderBy: { startsAt: "asc" }, take: 100 });
  return events.map((event) => ({ ...event, startsAt: event.startsAt.toISOString(), endsAt: event.endsAt.toISOString(), createdAt: event.createdAt.toISOString() }));
});

export const POST = api(async (request) => {
  const user = await requireUser(request);
  if (!user.hostelId || !user.consentSignals) throw new ApiError(403, "SIGNAL_OPT_IN_REQUIRED", "Opt in to campus signals before submitting an event");
  rateLimit(`event-signal:${user.id}`, 5, 24 * 60 * 60_000);
  const input = await readJson(request, CampusEventSubmitSchema);
  if (/\b(fuck|shit|bitch|asshole)\b/i.test(input.title)) throw new ApiError(400, "CONTENT_REJECTED", "Please remove language that is not suitable for the campus feed");
  const start = new Date(input.startsAt);
  const possibleDuplicates = await prisma.campusEvent.findMany({ where: { campusId: user.campusId, type: input.type, isDeleted: false, startsAt: { gte: new Date(start.getTime() - 15 * 60_000), lte: new Date(start.getTime() + 15 * 60_000) } }, select: { id: true, title: true } });
  const normalize = (title: string): string => title.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim();
  const duplicate = possibleDuplicates.find((event) => normalize(event.title) === normalize(input.title));
  if (duplicate) {
    await prisma.fraudFlag.create({ data: { userId: user.id, entityType: "CampusEvent", entityId: duplicate.id, reason: "Duplicate campus event submission", severity: "LOW" } });
    throw new ApiError(409, "DUPLICATE_SIGNAL", "A similar event is already on the campus calendar");
  }
  const event = await prisma.campusEvent.create({ data: { campusId: user.campusId, hostelScope: user.hostelId, type: input.type, title: input.title, startsAt: start, endsAt: new Date(input.endsAt), expectedParticipants: input.expectedParticipants, source: "STUDENT", status: "PENDING", submittedBy: user.id } });
  return { id: event.id, title: event.title, status: event.status, message: "Event submitted for campus admin review" };
});

