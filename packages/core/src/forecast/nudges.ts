export interface NudgeEligibility {
  optedIn: boolean;
  forecastSpike: boolean;
  sentToday: number;
  dailyCap: number;
  quietHours: boolean;
  lastSentAt?: number;
  now: number;
  cooldownMs: number;
}

export function shouldSendNudge(input: NudgeEligibility): { send: boolean; reason: string } {
  if (!input.optedIn) return { send: false, reason: "Student has not opted in to campus nudges" };
  if (!input.forecastSpike) return { send: false, reason: "No demand spike is forecast" };
  if (input.quietHours) return { send: false, reason: "Campus quiet hours are active" };
  if (input.sentToday >= input.dailyCap) return { send: false, reason: "Daily nudge limit reached" };
  if (input.lastSentAt !== undefined && input.now - input.lastSentAt < input.cooldownMs) return { send: false, reason: "Nudge cooldown is active" };
  return { send: true, reason: "Demand spike forecast and campus opt-in are active" };
}
