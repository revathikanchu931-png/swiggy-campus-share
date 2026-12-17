import { prisma } from "@campus-share/db";
import { api } from "@/lib/api";

export const GET = api(async () => prisma.campus.findMany({
  orderBy: { name: "asc" },
  select: { id: true, name: true, city: true, hostels: { select: { id: true, name: true, gateCurfewTime: true }, orderBy: { name: "asc" } } },
}));

