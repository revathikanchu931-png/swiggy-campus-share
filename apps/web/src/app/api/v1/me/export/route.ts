import { prisma } from "@campus-share/db";
import { api } from "@/lib/api";
import { requireUser } from "@/lib/auth";

export const GET = api(async (request) => {
  const user = await requireUser(request);
  const [profile, menus, events, votes, rewards, participations] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { id: true, name: true, email: true, collegeEmail: true, phone: true, campusId: true, hostelId: true, role: true, verified: true, consentSignals: true, consentVersion: true, consentedAt: true, preferences: true, notificationPrefs: true, createdAt: true } }),
    prisma.messMenu.findMany({ where: { submittedBy: user.id }, select: { id: true, date: true, mealType: true, items: true, status: true, isDeleted: true, createdAt: true } }),
    prisma.campusEvent.findMany({ where: { submittedBy: user.id }, select: { id: true, type: true, title: true, startsAt: true, endsAt: true, status: true, isDeleted: true, createdAt: true } }),
    prisma.messMenuVote.findMany({ where: { userId: user.id }, select: { menuId: true, tasteRating: true, accuracyVote: true, createdAt: true } }),
    prisma.rewardLedger.findMany({ where: { userId: user.id }, orderBy: { createdAt: "asc" } }),
    prisma.cartParticipant.findMany({ where: { userId: user.id }, include: { cart: { select: { id: true, status: true, restaurantId: true, opensAt: true, closesAt: true, order: { select: { status: true, totalPaise: true } } } } }, orderBy: { joinedAt: "desc" }, take: 200 }),
  ]);
  return { exportedAt: new Date().toISOString(), profile, submittedMenus: menus, submittedEvents: events, menuVotes: votes, rewardLedger: rewards, cartParticipation: participations };
});

