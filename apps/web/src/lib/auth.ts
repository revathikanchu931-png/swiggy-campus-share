import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";
import { prisma } from "@campus-share/db";
import { ApiError, rateLimit } from "./api.js";
import { readSessionSecret } from "./session-secret.js";

export const SESSION_COOKIE = "campus_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;
export const UserRoleSchema = z.enum(["STUDENT", "CAMPUS_ADMIN", "RESTAURANT", "SWIGGY_OPS"]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  campusId: string;
  hostelId: string | null;
  restaurantId: string | null;
  role: UserRole;
  verified: boolean;
  trustScore: number;
  consentSignals: boolean;
}

const secret = (): Uint8Array => readSessionSecret();

export async function createSessionToken(user: Pick<SessionUser, "id" | "role" | "campusId">): Promise<string> {
  return new SignJWT({ role: user.role, campusId: user.campusId }).setProtectedHeader({ alg: "HS256" }).setSubject(user.id).setIssuer("campus-share").setIssuedAt().setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`).sign(secret());
}

export function sessionCookie(token: string): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${token}; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}; HttpOnly; SameSite=Lax${secure}`;
}

function cookieValue(request: Request, name: string): string | null {
  const cookie = request.headers.get("cookie");
  if (!cookie) return null;
  for (const part of cookie.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=") || null;
  }
  return null;
}

export async function getSessionUser(request: Request): Promise<SessionUser | null> {
  const token = cookieValue(request, SESSION_COOKIE);
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { issuer: "campus-share" });
    if (!payload.sub) return null;
    const user = await prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, name: true, email: true, campusId: true, hostelId: true, restaurantId: true, role: true, verified: true, trustScore: true, consentSignals: true } });
    if (!user) return null;
    const role = UserRoleSchema.safeParse(user.role);
    if (!role.success) return null;
    return { ...user, role: role.data };
  } catch {
    return null;
  }
}

export async function requireUser(request: Request, roles?: readonly UserRole[]): Promise<SessionUser> {
  const user = await getSessionUser(request);
  if (!user || !user.verified) throw new ApiError(401, "UNAUTHENTICATED", "Sign in with your verified campus email to continue");
  rateLimit(`user:${user.id}`, 120, 60_000);
  if (roles && !roles.includes(user.role)) throw new ApiError(403, "FORBIDDEN", "Your role cannot perform this action");
  return user;
}

export async function findCampusForEmail(email: string, requestedCampusId?: string) {
  const domain = email.toLowerCase().split("@")[1];
  if (!domain) throw new ApiError(400, "INVALID_EMAIL", "Enter a valid college email");
  const campuses = await prisma.campus.findMany({ ...(requestedCampusId ? { where: { id: requestedCampusId } } : {}), select: { id: true, name: true, emailDomains: true } });
  const campus = campuses.find((entry) => Array.isArray(entry.emailDomains) && entry.emailDomains.some((allowed) => typeof allowed === "string" && allowed.toLowerCase() === domain));
  if (!campus) throw new ApiError(403, "CAMPUS_EMAIL_REQUIRED", "Use an email domain verified for a participating campus");
  return campus;
}

