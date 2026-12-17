import { api, ApiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { cartResponse, getCartRecord } from "@/lib/cart-view";
import { subscribeCart, type CartEvent } from "@/lib/events";

export const GET = api<{ params: { id: string } }>(async (request, { params }) => {
  const user = await requireUser(request);
  const cart = await getCartRecord(params.id);
  if (!cart) throw new ApiError(404, "CART_NOT_FOUND", "This shared cart no longer exists");
  if (cart.hostelId !== user.hostelId || cart.hostel.campusId !== user.campusId) throw new ApiError(403, "CART_ACCESS_DENIED", "This cart belongs to a different hostel");
  const encoder = new TextEncoder();
  let unsubscribe = (): void => undefined;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const close = (): void => {
        if (closed) return;
        closed = true;
        unsubscribe();
        if (heartbeat) clearInterval(heartbeat);
        try { controller.close(); } catch { /* Browser already closed the stream. */ }
      };
      const send = (event: CartEvent): void => {
        if (!closed) controller.enqueue(encoder.encode(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`));
      };
      const sendSnapshot = async (): Promise<void> => {
        try { send({ type: "cart.snapshot", cartId: cart.id, status: cart.status, version: cart.version, at: Date.now(), data: await cartResponse(cart.id) }); }
        catch { close(); }
      };
      unsubscribe = subscribeCart(cart.id, send);
      void sendSnapshot();
      heartbeat = setInterval(() => { if (!closed) controller.enqueue(encoder.encode(": heartbeat\n\n")); }, 15_000);
      request.signal.addEventListener("abort", close, { once: true });
    },
    cancel() { unsubscribe(); if (heartbeat) clearInterval(heartbeat); },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", connection: "keep-alive", "x-accel-buffering": "no" } });
});

