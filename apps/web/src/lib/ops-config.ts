import { prisma } from "@campus-share/db";

export async function readOpsNumber(key: string, fallback: number): Promise<number> {
  const entry = await prisma.opsConfig.findUnique({ where: { key }, select: { value: true } });
  return entry && typeof entry.value === "number" && Number.isFinite(entry.value) ? entry.value : fallback;
}

export async function readOpsText(key: string, fallback: string): Promise<string> {
  const entry = await prisma.opsConfig.findUnique({ where: { key }, select: { value: true } });
  return entry && typeof entry.value === "string" ? entry.value : fallback;
}

export async function readAllOpsConfig(): Promise<Record<string, string | number | boolean>> {
  const entries = await prisma.opsConfig.findMany({ orderBy: { key: "asc" } });
  return Object.fromEntries(entries.flatMap((entry) => typeof entry.value === "string" || typeof entry.value === "number" || typeof entry.value === "boolean" ? [[entry.key, entry.value]] : []));
}

