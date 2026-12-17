export function allocateLargestRemainder(
  total: number,
  weights: readonly number[],
  keys: readonly string[],
): number[] {
  if (!Number.isSafeInteger(total) || total < 0) throw new RangeError("total must be a non-negative integer");
  if (weights.length !== keys.length) throw new RangeError("weights and keys must have equal length");
  if (weights.some((weight) => !Number.isFinite(weight) || weight < 0)) throw new RangeError("weights must be finite and non-negative");
  if (weights.length === 0) return total === 0 ? [] : (() => { throw new RangeError("cannot allocate to no recipients"); })();
  const sum = weights.reduce((acc, weight) => acc + weight, 0);
  const normalized = sum === 0 ? weights.map(() => 1) : [...weights];
  const denominator = sum === 0 ? weights.length : sum;
  const raw = normalized.map((weight) => (total * weight) / denominator);
  const shares = raw.map(Math.floor);
  let remaining = total - shares.reduce((acc, share) => acc + share, 0);
  const order = raw.map((value, index) => ({ index, fraction: value - Math.floor(value), key: keys[index] ?? "" }))
    .sort((a, b) => b.fraction - a.fraction || a.key.localeCompare(b.key));
  for (const entry of order) {
    if (remaining === 0) break;
    shares[entry.index] = (shares[entry.index] ?? 0) + 1;
    remaining -= 1;
  }
  return shares;
}
