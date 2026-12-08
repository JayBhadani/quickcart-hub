import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { handle, readJson } from "@/server/errors";
import { listCustomerOrders, placeOrder } from "@/server/services/orders";
import { checkoutSchema } from "@/server/validation";

/** GET /api/orders — the logged-in customer's order history. */
export const GET = handle(async () => {
  const user = await requireUser("customer");
  return NextResponse.json(await listCustomerOrders(await getDb(), user.id));
});

/** POST /api/orders — checkout. Splits the cart into one sub-order per vendor. */
export const POST = handle(async (request: Request) => {
  const user = await requireUser("customer");
  const input = checkoutSchema.parse(await readJson(request));
  const order = await placeOrder(await getDb(), user.id, input);
  return NextResponse.json(order, { status: 201 });
});
