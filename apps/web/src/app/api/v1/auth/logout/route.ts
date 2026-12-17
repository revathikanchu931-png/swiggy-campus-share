import { NextResponse } from "next/server";
import { api } from "@/lib/api";
import { SESSION_COOKIE } from "@/lib/auth";

export const POST = api(async (request) => {
  const response = NextResponse.json({ data: { loggedOut: true }, requestId: request.headers.get("x-request-id") ?? crypto.randomUUID() }, { headers: { "cache-control": "no-store" } });
  response.headers.append("set-cookie", `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${process.env.NODE_ENV === "production" ? "; Secure" : ""}`);
  return response;
});

