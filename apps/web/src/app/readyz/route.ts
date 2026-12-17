import { prisma } from "@campus-share/db";

export async function GET(): Promise<Response> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ status: "ready", database: "ok" });
  } catch {
    return Response.json({ status: "not_ready", database: "error" }, { status: 503 });
  }
}

