import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const seed = (initial: number) => () => {
  let value = initial >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 0x1_0000_0000;
  };
};

async function main() {
  const rand = seed(20261215)();
  const campuses = [
    { id: "campus-iitb", name: "IIT Bombay", city: "Mumbai", emailDomains: ["iitb.ac.in"] },
    { id: "campus-vit", name: "VIT Vellore", city: "Vellore", emailDomains: ["vit.ac.in"] },
  ];
  for (const campus of campuses) {
    await prisma.campus.upsert({ where: { id: campus.id }, update: campus, create: campus });
  }
  const hostelIds: string[] = [];
  const hostelNames = ["Hostel A", "Hostel B", "Hostel C"];
  for (const [campusIndex, campus] of campuses.entries()) {
    for (const [hostelIndex, name] of hostelNames.entries()) {
      const id = `${campus.id}-hostel-${hostelIndex + 1}`;
      hostelIds.push(id);
      await prisma.hostel.upsert({
        where: { id },
        update: {},
        create: {
          id,
          campusId: campus.id,
          name,
          dropPointLabel: `${name} main gate`,
          dropPointLat: campusIndex === 0 ? 19.1334 + hostelIndex * 0.001 : 12.9698 + hostelIndex * 0.001,
          dropPointLng: campusIndex === 0 ? 72.9133 + hostelIndex * 0.001 : 79.1559 + hostelIndex * 0.001,
          gateCurfewTime: campusIndex === 0 ? "22:30" : "21:30",
          clusterKey: campus.id,
        },
      });
    }
  }
  const restaurants = Array.from({ length: 40 }, (_, index) => {
    const id = `restaurant-${String(index + 1).padStart(2, "0")}`;
    const name = ["Dosa Corner", "Campus Biryani", "Green Bowl", "Wok Express"][index % 4] + ` ${index + 1}`;
    return { id, name, cuisines: ["Indian", index % 2 ? "Chinese" : "South Indian"], rating: 3.8 + rand() * 1.1, etaMinutes: 20 + Math.floor(rand() * 20), minimumPaise: index % 3 === 0 ? 30000 : 0, serviceable: true, capacityPerSlot: 45 + Math.floor(rand() * 70), feeSchedule: { deliveryBasePaise: 3500, distanceBandPaise: 0, surgeBasisPoints: 10000, packagingByCategoryPaise: { MEAL: 500, SNACK: 300, DRINK: 200 }, consolidatedPackagingDiscountBasisPoints: 2500, platformFeePaise: 500, gstBasisPoints: 500, discountPaise: 0, pointsToPaise: 25, rewardCapPercent: 20, strategy: "PROPORTIONAL_TO_SUBTOTAL" } };
  });
  for (const [restaurantIndex, restaurant] of restaurants.entries()) {
    await prisma.restaurant.upsert({ where: { id: restaurant.id }, update: restaurant, create: restaurant });
    for (let itemIndex = 0; itemIndex < 5; itemIndex += 1) {
      const itemId = `${restaurant.id}-item-${itemIndex + 1}`;
      const data = { id: itemId, restaurantId: restaurant.id, name: (["Masala Dosa", "Paneer Wrap", "Veg Biryani", "Chicken Bowl", "Lemon Rice"] as const)[itemIndex]!, description: "Freshly prepared campus favourite", pricePaise: 9000 + ((restaurantIndex * 131 + itemIndex * 397) % 16000), prepMinutes: 12 + ((restaurantIndex + itemIndex) % 15), category: itemIndex % 2 === 0 ? "MEAL" : "SNACK", veg: itemIndex !== 3, weightGrams: 300 + 50 * itemIndex, available: true };
      await prisma.menuItem.upsert({ where: { id: itemId }, update: data, create: data });
    }
  }
  const users = campuses.map((campus, index) => ({ id: `demo-student-${index + 1}`, campusId: campus.id, hostelId: hostelIds[index * 3]!, name: (["Aarav Shah", "Ananya Rao"] as const)[index]!, email: `student${index + 1}@${campus.emailDomains[0]}`, collegeEmail: `student${index + 1}@${campus.emailDomains[0]}`, role: "STUDENT", verified: true, trustScore: 80, consentSignals: true, consentVersion: "2026-01", consentedAt: new Date() }));
  const demoRoles = [
    { id: "demo-campus-admin", campusId: campuses[0]!.id, hostelId: hostelIds[0]!, restaurantId: null, name: "Campus Admin", email: "admin@iitb.ac.in", collegeEmail: "admin@iitb.ac.in", role: "CAMPUS_ADMIN", verified: true, trustScore: 90, consentSignals: true },
    { id: "demo-restaurant-partner", campusId: campuses[0]!.id, hostelId: hostelIds[0]!, restaurantId: "restaurant-01", name: "Restaurant Partner", email: "partner@iitb.ac.in", collegeEmail: "partner@iitb.ac.in", role: "RESTAURANT", verified: true, trustScore: 60, consentSignals: false },
    { id: "demo-swiggy-ops", campusId: campuses[0]!.id, hostelId: hostelIds[0]!, restaurantId: null, name: "Swiggy Ops", email: "ops@iitb.ac.in", collegeEmail: "ops@iitb.ac.in", role: "SWIGGY_OPS", verified: true, trustScore: 100, consentSignals: false },
  ];
  for (const user of [...users, ...demoRoles]) await prisma.user.upsert({ where: { id: user.id }, update: user, create: user });
  const rules = [["MESS_MENU_VERIFIED", 10, 2, 8], ["ACCURACY_VOTE", 2, 5, 20], ["EVENT_VERIFIED", 15, 2, 5], ["CART_HOST_COMPLETED", 10, 3, 10], ["CART_JOINED", 3, 5, 20], ["FIRST_SIGNAL_BONUS", 5, 1, 1]] as const;
  for (const [key, points, dailyCap, weeklyCap] of rules) await prisma.rewardRule.upsert({ where: { key }, update: { points, dailyCap, weeklyCap }, create: { key, points, dailyCap, weeklyCap } });
  const opsDefaults = { CART_WINDOW_MINUTES: 15, BATCH_WINDOW_MINUTES: 7, BATCH_MAX_WAIT_MINUTES: 20, BATCH_DROP_RADIUS_METERS: 500, BATCH_MAX_ITEMS: 35, BATCH_MAX_WEIGHT_GRAMS: 18000, FEE_SPLIT_STRATEGY: "PROPORTIONAL_TO_SUBTOTAL", PREPREP_MIN_CONFIDENCE: 0.65, RIDER_COST_PER_TRIP_PAISE: 3500, PAYMENT_COST_PER_ORDER_PAISE: 0, CAC_PER_STUDENT_PAISE: 0 } as const;
  for (const [key, value] of Object.entries(opsDefaults)) await prisma.opsConfig.upsert({ where: { key }, update: { value }, create: { key, value } });
  const now = new Date();
  const start = new Date(now);
  start.setUTCDate(start.getUTCDate() - 56);
  for (const hostelId of hostelIds) {
    for (let day = 0; day < 56; day += 1) {
      const date = new Date(start);
      date.setUTCDate(start.getUTCDate() + day);
      for (const mealType of ["BREAKFAST", "LUNCH", "SNACKS", "DINNER"]) {
        const weekday = date.getUTCDay();
        const baseline = mealType === "DINNER" ? 20 : mealType === "LUNCH" ? 16 : 8;
        const demand = Math.max(0, Math.round(baseline * (weekday === 0 || weekday === 6 ? 0.74 : 1) * (0.8 + rand() * 0.4)));
        const slotStart = new Date(date);
        const hourUtc = mealType === "BREAKFAST" ? 3 : mealType === "LUNCH" ? 7 : mealType === "SNACKS" ? 10 : 14;
        const minuteUtc = mealType === "BREAKFAST" ? 30 : mealType === "SNACKS" ? 30 : 0;
        slotStart.setUTCHours(hourUtc, minuteUtc, 0, 0);
        await prisma.orderHistory.upsert({
          where: { hostelId_mealType_slotStart: { hostelId, mealType, slotStart } },
          update: {},
          create: { hostelId, mealType, slotStart, orderCount: demand, averageOrderValuePaise: 18000 + Math.floor(rand() * 8000) },
        });
        await prisma.forecastSnapshot.upsert({
          where: { hostelId_mealType_slotStart: { hostelId, mealType, slotStart } },
          update: {},
          create: { hostelId, mealType, slotStart, pointEstimate: demand, lower80: Math.max(0, demand - 5), upper80: demand + 5, confidence: 0.55 + rand() * 0.35, factors: { syntheticOrders: demand } },
        });
        if (mealType === "LUNCH" || mealType === "DINNER") {
          const menuId = `${hostelId}-${date.toISOString().slice(0, 10)}-${mealType}`;
          await prisma.messMenu.upsert({ where: { id: menuId }, update: {}, create: { id: menuId, hostelId, date, mealType, items: mealType === "DINNER" ? ["Dal", "Rice", "Seasonal curry"] : ["Roti", "Dal", "Vegetable curry"], source: "SYNTHETIC_SEED", status: "VERIFIED" } });
        }
      }
    }
  }
  const events = [
    { id: "event-exam-week", campusId: campuses[0]!.id, hostelScope: null, type: "EXAM", title: "End semester exams", startsAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 3, 9)), endsAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 10, 17)), expectedParticipants: 2400, source: "CAMPUS_ADMIN", status: "VERIFIED" },
    { id: "event-club-night", campusId: campuses[1]!.id, hostelScope: null, type: "CLUB_EVENT", title: "Student club night", startsAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 15)), endsAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 20)), expectedParticipants: 850, source: "CAMPUS_ADMIN", status: "VERIFIED" },
    { id: "event-curfew", campusId: campuses[0]!.id, hostelScope: hostelIds[0]!, type: "CURFEW", title: "Hostel gate curfew", startsAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 17)), endsAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 17, 30)), expectedParticipants: 500, source: "CAMPUS_ADMIN", status: "VERIFIED" },
  ];
  for (const event of events) await prisma.campusEvent.upsert({ where: { id: event.id }, update: {}, create: event });
  console.info(`Seed complete: ${campuses.length} campuses, ${hostelIds.length} hostels, ${restaurants.length} restaurants, 8 weeks synthetic history.`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => prisma.$disconnect());
