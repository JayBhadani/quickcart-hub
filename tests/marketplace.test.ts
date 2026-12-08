/**
 * Integration tests for the marketplace rules, run against a real
 * in-memory Postgres (PGlite).   npm test
 */
import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { DB } from "../src/server/db";
import * as s from "../src/server/db/schema";
import { DEMO_ACCOUNTS, seedIfEmpty } from "../src/server/db/seed";
import { ApiError } from "../src/server/errors";
import { settleVendor, settlementSummary } from "../src/server/services/admin";
import { compareBasket, searchCompare } from "../src/server/services/compare";
import { placeOrder, splitCommission, updateVendorOrderStatus } from "../src/server/services/orders";

let db: DB;
let customerId: number;
const shipping = {
  shippingName: "Test Buyer",
  shippingPhone: "9876543210",
  shippingAddress: "1, Test Street, Ahmedabad 380001",
  paymentMethod: "upi" as const,
};

async function productId(name: string) {
  const [row] = await db.select().from(s.products).where(eq(s.products.name, name));
  return row.id;
}
async function stockOf(id: number) {
  const [row] = await db.select().from(s.inventory).where(eq(s.inventory.productId, id));
  return row.quantity;
}

before(async () => {
  const client = new PGlite();
  const pg = drizzle(client, { schema: s });
  await migrate(pg, { migrationsFolder: "drizzle" });
  db = pg as unknown as DB;
  await seedIfEmpty(db);
  const [customer] = await db.select().from(s.users).where(eq(s.users.email, DEMO_ACCOUNTS.customer));
  customerId = customer.id;
});

describe("commission", () => {
  it("rounds to the nearest paisa and never loses money", () => {
    assert.deepEqual(splitCommission(58700, 1000), { commissionPaise: 5870, payoutPaise: 52830 });
    const odd = splitCommission(33333, 1250);
    assert.equal(odd.commissionPaise + odd.payoutPaise, 33333);
  });
});

describe("checkout", () => {
  it("splits one cart into one sub-order per vendor with correct totals", async () => {
    const rice = await productId("Organic Basmati Rice 1 kg"); // FreshMart, ₹149, 10 %
    const soap = await productId("Herbal Neem Soap (Pack of 4)"); // Daily Needs, ₹140, 12 %
    const riceBefore = await stockOf(rice);

    const order = await placeOrder(db, customerId, {
      ...shipping,
      items: [
        { productId: rice, quantity: 2 },
        { productId: soap, quantity: 1 },
        { productId: rice, quantity: 1 }, // duplicate line is merged
      ],
    });

    assert.equal(order.totalPaise, 3 * 14900 + 14000);
    assert.equal(order.vendorOrders.length, 2);
    assert.equal(await stockOf(rice), riceBefore - 3);

    const commissions = await db.select().from(s.commissions).where(eq(s.commissions.vendorOrderId, order.vendorOrders[0].id));
    assert.equal(commissions.length, 1);
    assert.equal(commissions[0].commissionPaise + commissions[0].payoutPaise, order.vendorOrders[0].subtotalPaise);

    const [payment] = await db.select().from(s.payments).where(eq(s.payments.orderId, order.id));
    assert.equal(payment.status, "paid");
    assert.equal(payment.amountPaise, order.totalPaise);
  });

  it("refuses to oversell and changes nothing when it fails", async () => {
    const rice = await productId("Organic Basmati Rice 1 kg");
    const jaggery = await productId("Jaggery Powder 1 kg"); // stock 0
    const riceBefore = await stockOf(rice);
    await assert.rejects(
      placeOrder(db, customerId, { ...shipping, items: [{ productId: rice, quantity: 1 }, { productId: jaggery, quantity: 1 }] }),
      (err: unknown) => err instanceof ApiError && err.status === 409,
    );
    assert.equal(await stockOf(rice), riceBefore, "transaction must roll back the rice reservation");
  });

  it("rejects products of vendors that are not approved", async () => {
    const [pending] = await db.select().from(s.vendors).where(eq(s.vendors.status, "pending"));
    const [p] = await db
      .insert(s.products)
      .values({ vendorId: pending.id, name: "Unapproved item", pricePaise: 1000 })
      .returning();
    await db.insert(s.inventory).values({ productId: p.id, quantity: 5 });
    await assert.rejects(
      placeOrder(db, customerId, { ...shipping, items: [{ productId: p.id, quantity: 1 }] }),
      (err: unknown) => err instanceof ApiError && err.status === 400,
    );
  });
});

describe("vendor order status", () => {
  it("follows pending → accepted → shipped → delivered and blocks skipping", async () => {
    const ghee = await productId("Desi Cow Ghee 500 ml");
    const order = await placeOrder(db, customerId, { ...shipping, paymentMethod: "cod", items: [{ productId: ghee, quantity: 1 }] });
    const vo = order.vendorOrders[0];

    await assert.rejects(updateVendorOrderStatus(db, vo.vendorId, vo.id, "delivered"));
    await assert.rejects(updateVendorOrderStatus(db, vo.vendorId + 1, vo.id, "accepted"), "another vendor cannot touch it");

    await updateVendorOrderStatus(db, vo.vendorId, vo.id, "accepted");
    await updateVendorOrderStatus(db, vo.vendorId, vo.id, "shipped");
    const done = await updateVendorOrderStatus(db, vo.vendorId, vo.id, "delivered");
    assert.equal(done.orderStatus, "completed");

    const [payment] = await db.select().from(s.payments).where(eq(s.payments.orderId, order.id));
    assert.equal(payment.status, "paid", "cash on delivery is collected on delivery");
  });

  it("cancelling restores stock and removes the commission", async () => {
    const pickle = await productId("Kesar Mango Pickle 500 g");
    const before = await stockOf(pickle);
    const order = await placeOrder(db, customerId, { ...shipping, items: [{ productId: pickle, quantity: 4 }] });
    assert.equal(await stockOf(pickle), before - 4);
    const vo = order.vendorOrders[0];
    const result = await updateVendorOrderStatus(db, vo.vendorId, vo.id, "cancelled");
    assert.equal(result.orderStatus, "cancelled");
    assert.equal(await stockOf(pickle), before);
    assert.equal((await db.select().from(s.commissions).where(eq(s.commissions.vendorOrderId, vo.id))).length, 0);
  });
});

describe("settlement", () => {
  it("pays out only delivered sub-orders, once", async () => {
    const [freshmart] = await db.select().from(s.vendors).where(eq(s.vendors.slug, "freshmart-ahmedabad"));
    const before = (await settlementSummary(db)).find((v) => v.vendorId === freshmart.id)!;
    assert.ok(before.payableNow > 0);
    const result = await settleVendor(db, freshmart.id);
    assert.equal(result.paidOutPaise, before.payableNow);
    const after = (await settlementSummary(db)).find((v) => v.vendorId === freshmart.id)!;
    assert.equal(after.payableNow, 0);
    assert.equal(after.settled, before.settled + before.payableNow);
    await assert.rejects(settleVendor(db, freshmart.id), "nothing left to settle");
  });
});

describe("price comparison", () => {
  const base = { q: "", platforms: [] as string[], inStock: false, sort: "relevance" as const };

  it("marks the lowest in-stock price, ignoring out-of-stock rows", async () => {
    const { items } = await searchCompare(db, { ...base, q: "atta" });
    const atta = items[0];
    const lowest = atta.prices.filter((p) => p.isLowest);
    assert.equal(lowest.length, 1);
    assert.equal(lowest[0].platform.slug, "zepto");
    assert.equal(lowest[0].pricePaise, 25900);
    assert.ok(atta.prices.some((p) => !p.inStock), "fixture has an out-of-stock Instamart row");
  });

  it("filters by platform and sorts by price", async () => {
    const { items } = await searchCompare(db, { ...base, platforms: ["blinkit"], sort: "price_asc" });
    assert.ok(items.every((p) => p.prices.every((x) => x.platform.slug === "blinkit")));
    const prices = items.map((p) => p.lowest?.pricePaise ?? Infinity);
    assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
  });

  it("finds the cheapest platform for a whole basket", async () => {
    const result = await compareBasket(db, [
      { slug: "tata-salt-1kg", quantity: 2 },
      { slug: "amul-butter-100g", quantity: 1 },
    ]);
    assert.equal(result.cheapest, "zepto");
    const instamart = result.totals.find((t) => t.platform.slug === "instamart")!;
    assert.equal(instamart.complete, false);
  });
});
