import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { prisma } from "@campus-share/db";

const OTP_TTL_MS = 5 * 60_000;
const hashCode = (code: string): string => createHash("sha256").update(code).digest("hex");

export async function issueOtp(email: string, name: string, now = Date.now()): Promise<void> {
  const key = email.toLowerCase();
  const code = process.env.NODE_ENV === "production" ? String(randomInt(100_000, 1_000_000)) : "123456";
  await prisma.otpChallenge.deleteMany({ where: { expiresAt: { lte: new Date(now) } } });
  await prisma.otpChallenge.upsert({
    where: { email: key },
    create: { email: key, codeHash: hashCode(code), expiresAt: new Date(now + OTP_TTL_MS), attempts: 0, name },
    update: { codeHash: hashCode(code), expiresAt: new Date(now + OTP_TTL_MS), attempts: 0, name },
  });
}

export async function verifyOtp(email: string, code: string, now = Date.now()): Promise<{ valid: boolean; name: string }> {
  const key = email.toLowerCase();
  return prisma.$transaction(async (tx) => {
    const entry = await tx.otpChallenge.findUnique({ where: { email: key } });
    if (!entry || entry.expiresAt.getTime() <= now || entry.attempts >= 5) {
      if (entry) await tx.otpChallenge.deleteMany({ where: { email: key } });
      return { valid: false, name: "" };
    }
    const attempt = await tx.otpChallenge.updateMany({
      where: { email: key, attempts: { lt: 5 }, expiresAt: { gt: new Date(now) } },
      data: { attempts: { increment: 1 } },
    });
    if (attempt.count !== 1) return { valid: false, name: "" };
    const valid = code.length > 0 && timingSafeEqual(Buffer.from(hashCode(code), "hex"), Buffer.from(entry.codeHash, "hex"));
    if (valid) await tx.otpChallenge.delete({ where: { email: key } });
    return { valid, name: valid ? entry.name : "" };
  });
}

