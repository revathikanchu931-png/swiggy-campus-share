import { NextResponse } from "next/server";
import { prisma } from "@campus-share/db";
import { api, ApiError, rateLimit, readJson, requestIp } from "@/lib/api";
import { createSessionToken, findCampusForEmail, sessionCookie, UserRoleSchema } from "@/lib/auth";
import { verifyOtp } from "@/lib/otp";
import { VerifyOtpSchema } from "@/lib/api-contracts";

export const POST = api(async (request) => {
  const input = await readJson(request, VerifyOtpSchema);
  rateLimit(`verify:${requestIp(request)}:${input.email}`, 8, 15 * 60_000);
  const verified = await verifyOtp(input.email, input.code);
  if (!verified.valid) throw new ApiError(401, "INVALID_OTP", "That code is invalid or expired");
  const campus = await findCampusForEmail(input.email, input.campusId);
  const existing = await prisma.user.findUnique({ where: { email: input.email }, select: { campusId: true } });
  if (existing && existing.campusId !== campus.id) throw new ApiError(403, "CAMPUS_MISMATCH", "This account belongs to a different campus");
  const user = await prisma.user.upsert({
    where: { email: input.email },
    update: { verified: true, collegeEmail: input.email },
    create: { email: input.email, collegeEmail: input.email, name: verified.name || "Campus student", campusId: campus.id, role: "STUDENT", verified: true },
    select: { id: true, role: true, campusId: true, name: true, email: true, hostelId: true, consentSignals: true },
  });
  const role = UserRoleSchema.parse(user.role);
  const token = await createSessionToken({ id: user.id, role, campusId: user.campusId });
  const response = NextResponse.json({ data: { user, needsOnboarding: !user.hostelId }, requestId: request.headers.get("x-request-id") ?? crypto.randomUUID() }, { headers: { "cache-control": "no-store" } });
  response.headers.append("set-cookie", sessionCookie(token));
  return response;
});

