export interface BatchCart {
  id: string;
  restaurantId: string;
  lockedAt: number;
  dropPoint: { lat: number; lng: number; label?: string };
  clusterKey?: string;
  itemCount: number;
  weightGrams: number;
  orderValuePaise: number;
  soloDeliveryCostPaise: number;
}

export interface BatchConfig {
  windowMinutes: number;
  maxDropDistanceMeters: number;
  maxItems: number;
  maxWeightGrams: number;
  maxWaitMinutes: number;
  riderTripCostPaise: number;
}

export interface OptimizedBatch {
  id: string;
  restaurantId: string;
  cartIds: string[];
  earliestLockedAt: number;
  latestLockedAt: number;
  riderAssignment: string;
  ordersPerRiderTrip: number;
  estimatedRiderCostSavedPaise: number;
  kitchenLoadSmoothingScore: number;
  itemCount: number;
  weightGrams: number;
}

export const haversineMeters = (a: { lat: number; lng: number }, b: { lat: number; lng: number }): number => {
  const radians = (degrees: number): number => degrees * Math.PI / 180;
  const dLat = radians(b.lat - a.lat);
  const dLng = radians(b.lng - a.lng);
  const term = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(term), Math.sqrt(1 - term));
};

function compatible(cart: BatchCart, group: readonly BatchCart[], config: BatchConfig): boolean {
  if (group.length === 0) return true;
  const anchor = group[0];
  if (!anchor || cart.restaurantId !== anchor.restaurantId) return false;
  const times = [...group.map((item) => item.lockedAt), cart.lockedAt];
  const earliest = Math.min(...times);
  const latest = Math.max(...times);
  if (latest - earliest > config.windowMinutes * 60_000 || latest - earliest > config.maxWaitMinutes * 60_000) return false;
  const sameCluster = Boolean(cart.clusterKey && group.every((item) => item.clusterKey === cart.clusterKey));
  if (!sameCluster && group.some((item) => haversineMeters(cart.dropPoint, item.dropPoint) > config.maxDropDistanceMeters)) return false;
  return group.reduce((sum, item) => sum + item.itemCount, cart.itemCount) <= config.maxItems && group.reduce((sum, item) => sum + item.weightGrams, cart.weightGrams) <= config.maxWeightGrams;
}

/** Greedy earliest-deadline grouping: O(n²) time, O(n) extra space. */
export function optimizeBatches(carts: readonly BatchCart[], config: BatchConfig): OptimizedBatch[] {
  if (carts.some((cart) => cart.itemCount > config.maxItems || cart.weightGrams > config.maxWeightGrams)) throw new RangeError("a cart exceeds the configured rider capacity");
  const sorted = [...carts].sort((a, b) => a.lockedAt - b.lockedAt || a.id.localeCompare(b.id));
  const groups: BatchCart[][] = [];
  for (const cart of sorted) {
    const match = groups.find((group) => compatible(cart, group, config));
    if (match) match.push(cart);
    else groups.push([cart]);
  }
  return groups.map((group, index) => {
    const times = group.map((cart) => cart.lockedAt);
    const earliestLockedAt = Math.min(...times);
    const latestLockedAt = Math.max(...times);
    const soloDeliveryCost = group.reduce((sum, cart) => sum + cart.soloDeliveryCostPaise, 0);
    const saved = Math.max(0, soloDeliveryCost - config.riderTripCostPaise);
    const spreadMinutes = (latestLockedAt - earliestLockedAt) / 60_000;
    const kitchenLoadSmoothingScore = Number(Math.min(1, spreadMinutes / Math.max(1, config.windowMinutes)).toFixed(2));
    return {
      id: `batch-${index + 1}`,
      restaurantId: group[0]?.restaurantId ?? "",
      cartIds: group.map((cart) => cart.id),
      earliestLockedAt,
      latestLockedAt,
      riderAssignment: `rider-batch-${index + 1}`,
      ordersPerRiderTrip: group.length,
      estimatedRiderCostSavedPaise: saved,
      kitchenLoadSmoothingScore,
      itemCount: group.reduce((sum, cart) => sum + cart.itemCount, 0),
      weightGrams: group.reduce((sum, cart) => sum + cart.weightGrams, 0),
    };
  });
}

export function bruteForceMinimumBatchCount(carts: readonly BatchCart[], config: BatchConfig): number {
  if (carts.length > 10) throw new RangeError("brute-force oracle is limited to 10 carts");
  const valid = carts.filter((cart) => cart.itemCount <= config.maxItems && cart.weightGrams <= config.maxWeightGrams);
  let best = valid.length;
  const groups: BatchCart[][] = [];
  const search = (index: number): void => {
    if (groups.length >= best) return;
    if (index === valid.length) {
      best = groups.length;
      return;
    }
    const cart = valid[index];
    if (!cart) return;
    for (const group of groups) {
      if (compatible(cart, group, config)) {
        group.push(cart);
        search(index + 1);
        group.pop();
      }
    }
    groups.push([cart]);
    search(index + 1);
    groups.pop();
  };
  search(0);
  return best;
}
