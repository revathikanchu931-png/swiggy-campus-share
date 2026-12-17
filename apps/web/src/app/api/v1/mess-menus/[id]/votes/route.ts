import { consensusMenu } from "@campus-share/core";
import { prisma } from "@campus-share/db";
import { api, ApiError, rateLimit, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { awardConfiguredReward } from "@/lib/rewards";
import { MessMenuVoteSchema } from "@/lib/api-contracts";

export const POST = api<{ params: { id: string } }>(async (request, { params }) => {
  const user = await requireUser(request);
  rateLimit(`menu-vote:${user.id}`, 30, 60 * 60_000);
  if (!user.hostelId || !user.consentSignals) throw new ApiError(403, "SIGNAL_OPT_IN_REQUIRED", "Opt in to campus signals before verifying menus");
  const input = await readJson(request, MessMenuVoteSchema);
  const menu = await prisma.messMenu.findUnique({ where: { id: params.id }, include: { hostel: { select: { id: true, campusId: true } } } });
  if (!menu || menu.isDeleted) throw new ApiError(404, "MENU_NOT_FOUND", "This mess menu is unavailable");
  if (menu.hostelId !== user.hostelId || menu.hostel.campusId !== user.campusId) throw new ApiError(403, "MENU_ACCESS_DENIED", "This menu belongs to a different hostel");
  if (menu.submittedBy === user.id) {
    await prisma.fraudFlag.create({ data: { userId: user.id, entityType: "MessMenu", entityId: menu.id, reason: "Submitter attempted to confirm their own menu", severity: "MEDIUM" } });
    throw new ApiError(403, "SELF_CONFIRMATION", "You cannot verify a menu that you submitted");
  }
  const existingVote = await prisma.messMenuVote.findUnique({ where: { userId_menuId: { userId: user.id, menuId: menu.id } }, select: { id: true } });
  if (existingVote) throw new ApiError(409, "VOTE_ALREADY_CAST", "You have already rated this menu");
  await prisma.$transaction(async (tx) => {
    await tx.messMenuVote.create({ data: { userId: user.id, menuId: menu.id, tasteRating: input.tasteRating, accuracyVote: input.accuracyVote } });
    const votes = await tx.messMenuVote.findMany({ where: { menuId: menu.id }, include: { user: { select: { id: true, trustScore: true } } } });
    const submittedItems = Array.isArray(menu.items) ? menu.items.filter((item): item is string => typeof item === "string") : [];
    const consensus = consensusMenu(votes.filter((vote) => vote.accuracyVote).map((vote) => ({ userId: vote.userId, trustScore: vote.user.trustScore, items: submittedItems })), 3);
    const verified = menu.status === "VERIFIED" || consensus.verified;
    await tx.messMenu.update({ where: { id: menu.id }, data: { status: verified ? "VERIFIED" : menu.status, consensus } });
    if (verified && menu.submittedBy) {
      await awardConfiguredReward(tx, menu.submittedBy, "MESS_MENU_VERIFIED", `mess-menu:${menu.id}:submitter`, "Mess menu confirmed by independent students", menu.id, new Date(), true);
      await awardConfiguredReward(tx, menu.submittedBy, "FIRST_SIGNAL_BONUS", `first-signal:${menu.submittedBy}:${new Date().toISOString().slice(0, 10)}`, "First verified campus signal today", menu.id, new Date(), true);
      for (const vote of votes.filter((entry) => entry.accuracyVote)) await awardConfiguredReward(tx, vote.userId, "ACCURACY_VOTE", `mess-menu:${menu.id}:vote:${vote.userId}`, "Accuracy-confirmed mess menu vote", menu.id, new Date(), true);
    }
  });
  return { menuId: menu.id, accepted: true, accuracyVote: input.accuracyVote };
});

