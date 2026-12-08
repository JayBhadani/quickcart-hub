import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import type { DB } from "../db";
import * as s from "../db/schema";
import { badRequest, conflict, notFound } from "../errors";
import type { CheckoutInput } from "../validation";

/** commission = subtotal × rate, rounded to the nearest paisa; vendor gets the rest. */
export function splitCommission(subtotalPaise: number, rateBps: number) {
  const commissionPaise = Math.round((subtotalPaise * rateBps) / 10_000);
  return { commissionPaise, payoutPaise: subtotalPaise - commissionPaise };
}

/**
 * Checkout. Runs in one transaction:
 *  1. load products (must be active and from an approved vendor)
 *  2. group cart lines by vendor -> one vendor_order per vendor
 *  3. reserve stock with a conditional UPDATE (quantity >= n), so two
 *     customers can never buy the last unit twice
 *  4. write order, vendor_orders, order_items, commission rows, payment
 */
export async function placeOrder(db: DB, customerId: number, input: CheckoutInput) {
  // Merge duplicate lines for the same product.
  const qty = new Map<number, number>();
  for (const it of input.items) qty.set(it.productId, (qty.get(it.productId) ?? 0) + it.quantity);
  const ids = [...qty.keys()];

  return db.transaction(async (tx) => {
    const rows = await tx
      .select({ product: s.products, vendor: s.vendors })
      .from(s.products)
      .innerJoin(s.vendors, eq(s.products.vendorId, s.vendors.id))
      .where(inArray(s.products.id, ids));

    if (rows.length !== ids.length) throw badRequest("Some products in your cart no longer exist");
    for (const { product, vendor } of rows) {
      if (!product.isActive || vendor.status !== "approved") {
        throw badRequest(`${product.name} is not available right now`);
      }
    }

    // Reserve stock.
    for (const { product } of rows) {
      const n = qty.get(product.id)!;
      const updated = await tx
        .update(s.inventory)
        .set({ quantity: sql`${s.inventory.quantity} - ${n}`, updatedAt: new Date() })
        .where(and(eq(s.inventory.productId, product.id), gte(s.inventory.quantity, n)))
        .returning({ left: s.inventory.quantity });
      if (!updated.length) throw conflict(`Only limited stock left for ${product.name}. Reduce the quantity.`);
    }

    // Group by vendor.
    const groups = new Map<number, { vendor: typeof s.vendors.$inferSelect; lines: typeof rows }>();
    for (const row of rows) {
      const g = groups.get(row.vendor.id) ?? { vendor: row.vendor, lines: [] };
      g.lines.push(row);
      groups.set(row.vendor.id, g);
    }

    const total = rows.reduce((sum, r) => sum + r.product.pricePaise * qty.get(r.product.id)!, 0);
    const [order] = await tx
      .insert(s.orders)
      .values({
        customerId,
        totalPaise: total,
        shippingName: input.shippingName,
        shippingPhone: input.shippingPhone,
        shippingAddress: input.shippingAddress,
      })
      .returning();

    const vendorOrders = [];
    for (const { vendor, lines } of groups.values()) {
      const subtotal = lines.reduce((sum, r) => sum + r.product.pricePaise * qty.get(r.product.id)!, 0);
      const [vo] = await tx
        .insert(s.vendorOrders)
        .values({ orderId: order.id, vendorId: vendor.id, subtotalPaise: subtotal })
        .returning();
      await tx.insert(s.orderItems).values(
        lines.map(({ product }) => ({
          orderId: order.id,
          vendorOrderId: vo.id,
          productId: product.id,
          productName: product.name,
          unitPricePaise: product.pricePaise,
          quantity: qty.get(product.id)!,
          lineTotalPaise: product.pricePaise * qty.get(product.id)!,
        })),
      );
      const split = splitCommission(subtotal, vendor.commissionBps);
      await tx.insert(s.commissions).values({
        vendorOrderId: vo.id,
        vendorId: vendor.id,
        rateBps: vendor.commissionBps,
        ...split,
      });
      vendorOrders.push(vo);
    }

    // Payment: UPI/card go through a mock gateway that always succeeds;
    // COD stays pending until the goods are delivered.
    const online = input.paymentMethod !== "cod";
    await tx.insert(s.payments).values({
      orderId: order.id,
      method: input.paymentMethod,
      amountPaise: total,
      status: online ? "paid" : "pending",
      reference: online ? `MOCK-${Date.now().toString(36).toUpperCase()}-${order.id}` : null,
    });

    return { ...order, vendorOrders };
  });
}

const NEXT_STATUS: Record<string, string[]> = {
  pending: ["accepted", "cancelled"],
  accepted: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
};

/** A vendor moves only its own sub-order through pending → accepted → shipped → delivered. */
export async function updateVendorOrderStatus(
  db: DB,
  vendorId: number,
  vendorOrderId: number,
  status: "accepted" | "shipped" | "delivered" | "cancelled",
) {
  return db.transaction(async (tx) => {
    const vo = await tx.query.vendorOrders.findFirst({
      where: and(eq(s.vendorOrders.id, vendorOrderId), eq(s.vendorOrders.vendorId, vendorId)),
      with: { items: true },
    });
    if (!vo) throw notFound("Order not found");
    if (!NEXT_STATUS[vo.status].includes(status)) {
      throw badRequest(`Cannot change an order from ${vo.status} to ${status}`);
    }

    await tx.update(s.vendorOrders).set({ status, updatedAt: new Date() }).where(eq(s.vendorOrders.id, vo.id));

    if (status === "cancelled") {
      // Put the stock back and drop the commission for this sub-order.
      for (const item of vo.items) {
        if (item.productId) {
          await tx
            .update(s.inventory)
            .set({ quantity: sql`${s.inventory.quantity} + ${item.quantity}`, updatedAt: new Date() })
            .where(eq(s.inventory.productId, item.productId));
        }
      }
      await tx.delete(s.commissions).where(eq(s.commissions.vendorOrderId, vo.id));
    }

    // Roll the parent order status up from its vendor sub-orders.
    const siblings = await tx.select().from(s.vendorOrders).where(eq(s.vendorOrders.orderId, vo.orderId));
    const statuses = siblings.map((x) => x.status);
    let orderStatus: "placed" | "processing" | "completed" | "cancelled" = "processing";
    if (statuses.every((x) => x === "cancelled")) orderStatus = "cancelled";
    else if (statuses.every((x) => x === "delivered" || x === "cancelled")) orderStatus = "completed";
    else if (statuses.every((x) => x === "pending")) orderStatus = "placed";
    await tx.update(s.orders).set({ status: orderStatus }).where(eq(s.orders.id, vo.orderId));

    // Cash on delivery is collected once everything is delivered.
    if (orderStatus === "completed") {
      await tx
        .update(s.payments)
        .set({ status: "paid", reference: sql`coalesce(${s.payments.reference}, 'COD-COLLECTED')` })
        .where(and(eq(s.payments.orderId, vo.orderId), eq(s.payments.method, "cod"), eq(s.payments.status, "pending")));
    }
    return { id: vo.id, status, orderStatus };
  });
}

export async function listCustomerOrders(db: DB, customerId: number) {
  return db.query.orders.findMany({
    where: eq(s.orders.customerId, customerId),
    orderBy: desc(s.orders.createdAt),
    with: {
      payments: true,
      vendorOrders: { with: { vendor: { columns: { storeName: true } }, items: true } },
    },
  });
}

export async function listVendorOrders(db: DB, vendorId: number) {
  return db.query.vendorOrders.findMany({
    where: eq(s.vendorOrders.vendorId, vendorId),
    orderBy: desc(s.vendorOrders.createdAt),
    with: {
      items: true,
      commission: true,
      order: {
        columns: { id: true, shippingName: true, shippingPhone: true, shippingAddress: true, createdAt: true },
        with: { payments: { columns: { method: true, status: true } } },
      },
    },
  });
}
