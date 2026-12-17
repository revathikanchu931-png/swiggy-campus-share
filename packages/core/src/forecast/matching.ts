export interface OpenCartCandidate {
  id: string;
  closesAt: number;
  restaurantId: string;
  cuisinePreferences: readonly string[];
  restaurantCuisines: readonly string[];
  savingsEstimatePaise: number;
}

export function rankOpenCarts(carts: readonly OpenCartCandidate[], now: number, affinity: Readonly<Record<string, number>>): OpenCartCandidate[] {
  return [...carts].filter((cart) => cart.closesAt > now).sort((a, b) => {
    const score = (cart: OpenCartCandidate) => {
      const remainingMinutes = (cart.closesAt - now) / 60_000;
      const cuisineMatch = cart.restaurantCuisines.some((cuisine) => cart.cuisinePreferences.includes(cuisine)) ? 1 : 0;
      return (affinity[cart.restaurantId] ?? 0) * 4 + cuisineMatch * 2 + Math.max(0, cart.savingsEstimatePaise) / 1000 - remainingMinutes * 0.08;
    };
    return score(b) - score(a) || a.id.localeCompare(b.id);
  });
}
