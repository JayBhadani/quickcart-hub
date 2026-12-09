import bcrypt from "bcryptjs";
import { count } from "drizzle-orm";
import type { DB } from "./index";
import * as s from "./schema";
import { importPrices } from "../services/compare";
import { placeOrder, updateVendorOrderStatus } from "../services/orders";

/** Demo accounts. These are test credentials for reviewers, shown on the home page. */
export const DEMO_PASSWORD = "Demo@1234";
export const DEMO_ACCOUNTS = {
  admin: "admin@quickcart.test",
  vendor1: "freshmart@quickcart.test",
  vendor2: "dailyneeds@quickcart.test",
  vendor3: "farmfresh@quickcart.test",
  customer: "customer@quickcart.test",
} as const;

const CATEGORIES = [
  ["Groceries & Staples", "groceries-staples"],
  ["Oils & Ghee", "oils-ghee"],
  ["Pickles & Spreads", "pickles-spreads"],
  ["Home & Kitchen", "home-kitchen"],
  ["Personal Care", "personal-care"],
] as const;

type SeedProduct = {
  name: string;
  category: string;
  price: number;
  mrp: number;
  stock: number;
  image: string;
  description: string;
};

const FRESHMART: SeedProduct[] = [
  { name: "Organic Basmati Rice 1 kg", category: "groceries-staples", price: 149, mrp: 180, stock: 40, image: "basmati-rice", description: "Long-grain aged basmati rice, organically grown." },
  { name: "Cold Pressed Groundnut Oil 1 L", category: "oils-ghee", price: 289, mrp: 340, stock: 25, image: "groundnut-oil", description: "Wood-pressed groundnut oil from Saurashtra." },
  { name: "Desi Cow Ghee 500 ml", category: "oils-ghee", price: 499, mrp: 560, stock: 15, image: "cow-ghee", description: "Bilona-method ghee made from A2 cow milk." },
  { name: "Multigrain Atta 5 kg", category: "groceries-staples", price: 329, mrp: 375, stock: 20, image: "multigrain-atta", description: "Wheat, jowar, bajra, ragi and oats in one flour." },
  { name: "Kesar Mango Pickle 500 g", category: "pickles-spreads", price: 179, mrp: 199, stock: 30, image: "mango-pickle", description: "Gujarati-style sweet and sour mango pickle." },
  { name: "Jaggery Powder 1 kg", category: "groceries-staples", price: 119, mrp: 140, stock: 0, image: "jaggery", description: "Chemical-free jaggery powder. Currently out of stock." },
];

const DAILYNEEDS: SeedProduct[] = [
  { name: "Steel Water Bottle 1 L", category: "home-kitchen", price: 349, mrp: 499, stock: 50, image: "steel-bottle", description: "Leak-proof stainless steel bottle." },
  { name: "Cotton Kitchen Towels (Set of 3)", category: "home-kitchen", price: 199, mrp: 299, stock: 35, image: "kitchen-towels", description: "Absorbent, quick-dry cotton towels." },
  { name: "Herbal Neem Soap (Pack of 4)", category: "personal-care", price: 140, mrp: 160, stock: 60, image: "neem-soap", description: "Neem and tulsi bathing bars." },
  { name: "Bamboo Toothbrush (Pack of 2)", category: "personal-care", price: 99, mrp: 129, stock: 45, image: "bamboo-brush", description: "Biodegradable bamboo handle, soft bristles." },
  { name: "Copper Tumbler 300 ml", category: "home-kitchen", price: 259, mrp: 320, stock: 18, image: "copper-tumbler", description: "Pure copper tumbler with a lacquer finish." },
];

export async function seedIfEmpty(db: DB): Promise<void> {
  const [{ n }] = await db.select({ n: count() }).from(s.users);
  if (n > 0) return;

  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const insertedUsers = await db
    .insert(s.users)
    .values([
      { name: "Platform Admin", email: DEMO_ACCOUNTS.admin, passwordHash: hash, role: "admin" },
      { name: "Ravi Patel", email: DEMO_ACCOUNTS.vendor1, passwordHash: hash, role: "vendor" },
      { name: "Meena Shah", email: DEMO_ACCOUNTS.vendor2, passwordHash: hash, role: "vendor" },
      { name: "Kiran Desai", email: DEMO_ACCOUNTS.vendor3, passwordHash: hash, role: "vendor" },
      { name: "Demo Customer", email: DEMO_ACCOUNTS.customer, passwordHash: hash, role: "customer" },
    ])
    .returning();
  const byEmail = Object.fromEntries(insertedUsers.map((u) => [u.email, u]));

  const [v1, v2] = await db
    .insert(s.vendors)
    .values([
      { userId: byEmail[DEMO_ACCOUNTS.vendor1].id, storeName: "FreshMart Ahmedabad", slug: "freshmart-ahmedabad", phone: "9000000001", city: "Ahmedabad", status: "approved", commissionBps: 1000 },
      { userId: byEmail[DEMO_ACCOUNTS.vendor2].id, storeName: "Daily Needs Rajkot", slug: "daily-needs-rajkot", phone: "9000000002", city: "Rajkot", status: "approved", commissionBps: 1200 },
      { userId: byEmail[DEMO_ACCOUNTS.vendor3].id, storeName: "Gujarat Farm Fresh", slug: "gujarat-farm-fresh", phone: "9000000003", city: "Surat", status: "pending", commissionBps: 1000 },
    ])
    .returning();

  const cats = await db
    .insert(s.categories)
    .values(CATEGORIES.map(([name, slug]) => ({ name, slug })))
    .returning();
  const catId = Object.fromEntries(cats.map((c) => [c.slug, c.id]));

  const productIds: Record<string, number> = {};
  for (const [vendorId, list] of [
    [v1.id, FRESHMART],
    [v2.id, DAILYNEEDS],
  ] as const) {
    for (const p of list) {
      const [row] = await db
        .insert(s.products)
        .values({
          vendorId,
          categoryId: catId[p.category],
          name: p.name,
          description: p.description,
          pricePaise: p.price * 100,
          mrpPaise: p.mrp * 100,
          imageUrl: `/img/shop/${p.image}.webp`,
        })
        .returning();
      await db.insert(s.inventory).values({ productId: row.id, quantity: p.stock });
      productIds[p.image] = row.id;
    }
  }

  await importPrices(db);

  // One delivered order spanning both vendors, so order history,
  // vendor-wise splitting and commissions have something to show.
  const customerId = byEmail[DEMO_ACCOUNTS.customer].id;
  const order = await placeOrder(db, customerId, {
    items: [
      { productId: productIds["basmati-rice"], quantity: 2 },
      { productId: productIds["groundnut-oil"], quantity: 1 },
      { productId: productIds["steel-bottle"], quantity: 1 },
    ],
    shippingName: "Demo Customer",
    shippingPhone: "9000000009",
    shippingAddress: "12, CG Road, Navrangpura, Ahmedabad 380009",
    paymentMethod: "upi",
  });
  for (const vo of order.vendorOrders) {
    for (const status of ["accepted", "shipped", "delivered"] as const) {
      await updateVendorOrderStatus(db, vo.vendorId, vo.id, status);
    }
  }
  // A second, still-open order for the vendor dashboard.
  await placeOrder(db, customerId, {
    items: [
      { productId: productIds["cow-ghee"], quantity: 1 },
      { productId: productIds["neem-soap"], quantity: 2 },
    ],
    shippingName: "Demo Customer",
    shippingPhone: "9000000009",
    shippingAddress: "12, CG Road, Navrangpura, Ahmedabad 380009",
    paymentMethod: "cod",
  });
}
