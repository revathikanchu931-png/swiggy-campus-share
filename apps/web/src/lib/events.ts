export interface CartEvent { type: string; cartId: string; status?: string; version?: number; at: number; data?: unknown }
type Subscriber = (event: CartEvent) => void;
const subscribers = new Map<string, Set<Subscriber>>();

export function publishCartEvent(event: CartEvent): void {
  for (const subscriber of subscribers.get(event.cartId) ?? []) subscriber(event);
}

export function subscribeCart(cartId: string, subscriber: Subscriber): () => void {
  const listeners = subscribers.get(cartId) ?? new Set<Subscriber>();
  listeners.add(subscriber);
  subscribers.set(cartId, listeners);
  return () => {
    listeners.delete(subscriber);
    if (listeners.size === 0) subscribers.delete(cartId);
  };
}

