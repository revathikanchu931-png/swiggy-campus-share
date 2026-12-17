import { api, rateLimit, readJson, requestIp } from "@/lib/api";
import { findCampusForEmail } from "@/lib/auth";
import { issueOtp } from "@/lib/otp";
import { RequestOtpSchema } from "@/lib/api-contracts";

export const POST = api(async (request) => {
  const input = await readJson(request, RequestOtpSchema);
  rateLimit(`otp:${requestIp(request)}:${input.email}`, 5, 15 * 60_000);
  const campus = await findCampusForEmail(input.email, input.campusId);
  await issueOtp(input.email, input.name);
  return { sent: true, campus: { id: campus.id, name: campus.name }, ...(process.env.NODE_ENV === "production" ? {} : { developmentOtp: "123456" }) };
});

