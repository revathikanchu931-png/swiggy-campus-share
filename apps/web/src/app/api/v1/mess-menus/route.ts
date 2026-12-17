import { areNearDuplicateSignals, RuleBasedAiProvider } from "@campus-share/core";
import { prisma } from "@campus-share/db";
import { api, ApiError, rateLimit, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { MessMenuSubmitSchema } from "@/lib/api-contracts";
const provider = new RuleBasedAiProvider();
const badLanguage = /\b(fuck|shit|bitch|asshole)\b/i;

export const GET = api(async (request) => {
  const user = await requireUser(request);
  if (!user.hostelId) throw new ApiError(409, "ONBOARDING_REQUIRED", "Choose your hostel to view mess menus");
  const menus = await prisma.messMenu.findMany({ where: { hostelId: user.hostelId, isDeleted: false }, include: { votes: { select: { tasteRating: true, accuracyVote: true } } }, orderBy: [{ date: "desc" }, { mealType: "asc" }], take: 60 });
  return menus.map((menu) => {
    const items = Array.isArray(menu.items) ? menu.items.filter((item): item is string => typeof item === "string") : [];
    const rating = menu.votes.length ? menu.votes.reduce((sum, vote) => sum + vote.tasteRating, 0) / menu.votes.length : null;
    return { id: menu.id, date: menu.date.toISOString().slice(0, 10), mealType: menu.mealType, items, status: menu.status, source: menu.source, isOwnSubmission: menu.submittedBy === user.id, rating, voteCount: menu.votes.length, accuracyConfirmations: menu.votes.filter((vote) => vote.accuracyVote).length };
  });
});

export const POST = api(async (request) => {
  const user = await requireUser(request);
  if (!user.hostelId || !user.consentSignals) throw new ApiError(403, "SIGNAL_OPT_IN_REQUIRED", "Opt in to campus signals in onboarding before submitting a menu");
  rateLimit(`menu-signal:${user.id}`, 3, 24 * 60 * 60_000);
  const input = await readJson(request, MessMenuSubmitSchema);
  if (badLanguage.test(input.text)) throw new ApiError(400, "CONTENT_REJECTED", "Please remove language that is not suitable for the campus feed");
  const parsed = await provider.parseMessMenu(input.text);
  if (parsed.items.length === 0) throw new ApiError(400, "MENU_ITEMS_REQUIRED", "Add at least one menu item");
  const date = new Date(`${input.date}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime())) throw new ApiError(400, "INVALID_DATE", "Choose a valid menu date");
  const existing = await prisma.messMenu.findMany({ where: { hostelId: user.hostelId, date, mealType: input.mealType, isDeleted: false }, select: { id: true, items: true } });
  const duplicate = existing.find((menu) => Array.isArray(menu.items) && areNearDuplicateSignals(parsed.items, menu.items.filter((item): item is string => typeof item === "string")));
  if (duplicate) {
    await prisma.fraudFlag.create({ data: { userId: user.id, entityType: "MessMenu", entityId: duplicate.id, reason: "Near-duplicate mess menu submission", severity: "LOW" } });
    throw new ApiError(409, "DUPLICATE_SIGNAL", "A similar menu has already been submitted for this meal");
  }
  const menu = await prisma.messMenu.create({ data: { hostelId: user.hostelId, date, mealType: input.mealType, items: parsed.items, source: "STUDENT", submittedBy: user.id, status: "PENDING" } });
  return { id: menu.id, items: parsed.items, status: menu.status, message: "Menu submitted for independent confirmation" };
});

