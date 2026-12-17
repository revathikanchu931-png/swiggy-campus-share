export interface RewardEntry {
  userId: string;
  type: string;
  points: number;
  reason: string;
  refId?: string;
  idempotencyKey: string;
  createdAt: number;
}

export interface RewardDecision {
  eligible: boolean;
  verified: boolean;
  independentConfirmations: number;
  requiredConfirmations: number;
  selfConfirmed: boolean;
  duplicate: boolean;
  trustScore: number;
  points: number;
  dailyRemaining: number;
  weeklyRemaining: number;
}

export function awardReward(ledger: readonly RewardEntry[], decision: RewardDecision, proposed: RewardEntry): { ledger: RewardEntry[]; awarded: boolean; fraudFlag?: string } {
  const existing = ledger.find((entry) => entry.idempotencyKey === proposed.idempotencyKey);
  if (existing) return { ledger: [...ledger], awarded: false };
  if (decision.selfConfirmed || decision.duplicate) return { ledger: [...ledger], awarded: false, fraudFlag: decision.selfConfirmed ? "SELF_CONFIRMATION" : "DUPLICATE_SIGNAL" };
  const consensus = decision.verified || decision.independentConfirmations >= decision.requiredConfirmations;
  const points = Math.max(0, Math.min(decision.points, decision.dailyRemaining, decision.weeklyRemaining));
  if (!decision.eligible || !consensus || decision.trustScore < 20 || points === 0) return { ledger: [...ledger], awarded: false };
  return { ledger: [...ledger, { ...proposed, points }], awarded: true };
}

export function rewardBalance(ledger: readonly RewardEntry[], userId: string): number {
  return ledger.filter((entry) => entry.userId === userId).reduce((balance, entry) => balance + entry.points, 0);
}

export function reconcileRewardBalance(cachedBalance: number, ledger: readonly RewardEntry[], userId: string): boolean {
  return cachedBalance === rewardBalance(ledger, userId);
}
