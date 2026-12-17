import { api, ApiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { cartResponse, getCartRecord } from "@/lib/cart-view";

export const GET = api<{ params: { id: string } }>(async (request, { params }) => {
  const user = await requireUser(request);
  const cart = await getCartRecord(params.id);
  if (!cart) throw new ApiError(404, "CART_NOT_FOUND", "This shared cart no longer exists");
  if (cart.hostelId !== user.hostelId || cart.hostel.campusId !== user.campusId) throw new ApiError(403, "CART_ACCESS_DENIED", "This cart belongs to a different hostel");
  return cartResponse(cart.id);
});

