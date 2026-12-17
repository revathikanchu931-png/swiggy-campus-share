export interface AiProvider {
  parseMessMenu(text: string): Promise<{ items: string[] }>;
}

const knownFoods = ["idli", "dosa", "poha", "upma", "roti", "chapati", "rice", "dal", "paneer", "biryani", "curd", "sambar", "vegetable", "chicken", "egg", "pulao", "khichdi", "salad", "paratha"];

export class RuleBasedAiProvider implements AiProvider {
  async parseMessMenu(text: string): Promise<{ items: string[] }> {
    const normalized = text.toLowerCase().replace(/\b(and|with|served|menu)\b/g, ",");
    const tokens = normalized.split(/[,;\n|]+/).map((item) => item.trim()).filter(Boolean);
    const matches = tokens.flatMap((token) => knownFoods.filter((food) => token.includes(food)).map((food) => `${food[0]?.toUpperCase() ?? ""}${food.slice(1)}`));
    const unique = [...new Set(matches)];
    return { items: unique.length > 0 ? unique : tokens.filter((token) => token.length <= 60).map((token) => token.replace(/\b\w/g, (char) => char.toUpperCase())) };
  }
}

export function normalizedSignalItems(items: readonly string[]): string[] {
  return [...new Set(items.map((item) => item.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim()).filter(Boolean))].sort();
}

export function areNearDuplicateSignals(left: readonly string[], right: readonly string[], threshold = 0.75): boolean {
  const a = new Set(normalizedSignalItems(left));
  const b = new Set(normalizedSignalItems(right));
  if (a.size === 0 || b.size === 0) return false;
  const intersection = [...a].filter((item) => b.has(item)).length;
  const union = new Set([...a, ...b]).size;
  return intersection / union >= threshold;
}

export interface TrustedVote { userId: string; trustScore: number; items: readonly string[]; adminApproved?: boolean }

export function consensusMenu(votes: readonly TrustedVote[], minimumIndependent = 3): { items: string[]; verified: boolean; supporters: number } {
  const byUser = new Map<string, TrustedVote>();
  for (const vote of votes) if (!byUser.has(vote.userId)) byUser.set(vote.userId, vote);
  const independentVotes = [...byUser.values()];
  const userSet = new Set(independentVotes.map((vote) => vote.userId));
  const totalWeight = independentVotes.reduce((sum, vote) => sum + Math.max(0, vote.trustScore), 0);
  if (totalWeight === 0) return { items: [], verified: independentVotes.some((vote) => vote.adminApproved), supporters: 0 };
  const scores = new Map<string, number>();
  for (const vote of independentVotes) for (const item of normalizedSignalItems(vote.items)) scores.set(item, (scores.get(item) ?? 0) + Math.max(0, vote.trustScore));
  const items = [...scores].filter(([, score]) => score / totalWeight >= 0.5).map(([item]) => item).sort();
  const adminApproved = independentVotes.some((vote) => vote.adminApproved);
  return { items, verified: adminApproved || (userSet.size >= minimumIndependent && items.length > 0), supporters: userSet.size };
}

export interface PrepRecommendation { itemId: string; quantity: number; confidence: number; forecastWindow: number }

export function generatePreprepRecommendations(
  cartItemQuantities: Readonly<Record<string, number>>,
  forecast: Readonly<Record<string, number>>,
  confidenceByItem: Readonly<Record<string, number>>,
  forecastWindow: number,
  threshold: number,
): PrepRecommendation[] {
  const ids = new Set([...Object.keys(cartItemQuantities), ...Object.keys(forecast)]);
  return [...ids].map((itemId) => ({ itemId, quantity: Math.max(0, Math.ceil((cartItemQuantities[itemId] ?? 0) + (forecast[itemId] ?? 0))), confidence: Math.max(0, Math.min(1, confidenceByItem[itemId] ?? 0)), forecastWindow })).filter((signal) => signal.quantity > 0 && signal.confidence >= threshold).sort((a, b) => a.itemId.localeCompare(b.itemId));
}
