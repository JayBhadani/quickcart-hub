/**
 * Database schema (PostgreSQL, via Drizzle ORM).
 *
 * Money is stored as integer paise (₹1 = 100 paise) everywhere, so no
 * floating-point rounding can ever change an amount.
 *
 * Marketplace (Task 2):
 *   users ─1:1─ vendors ─1:n─ products ─1:1─ inventory
 *   categories ─1:n─ products
 *   users(customer) ─1:n─ orders ─1:n─ vendor_orders ─1:n─ order_items
 *   orders ─1:n─ payments ; vendor_orders ─1:1─ commissions
 *
 * Price comparison (Task 1):
 *   platforms ─1:n─ product_prices ─n:1─ compare_products
 */
import { relations, sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const userRole = pgEnum("user_role", ["customer", "vendor", "admin"]);
export const vendorStatus = pgEnum("vendor_status", ["pending", "approved", "rejected"]);
export const orderStatus = pgEnum("order_status", ["placed", "processing", "completed", "cancelled"]);
export const vendorOrderStatus = pgEnum("vendor_order_status", [
  "pending",
  "accepted",
  "shipped",
  "delivered",
  "cancelled",
]);
export const paymentMethod = pgEnum("payment_method", ["cod", "upi", "card"]);
export const paymentStatus = pgEnum("payment_status", ["pending", "paid", "failed", "refunded"]);
export const commissionStatus = pgEnum("commission_status", ["pending", "settled"]);

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

// ───────────────────────── Users & vendors ─────────────────────────

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: userRole("role").notNull().default("customer"),
  createdAt: createdAt(),
});

export const vendors = pgTable("vendors", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  storeName: text("store_name").notNull(),
  slug: text("slug").notNull().unique(),
  phone: text("phone"),
  city: text("city"),
  status: vendorStatus("status").notNull().default("pending"),
  // basis points: 1000 = 10.00 %
  commissionBps: integer("commission_bps").notNull().default(1000),
  createdAt: createdAt(),
});

// ───────────────────────── Catalog ─────────────────────────

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  slug: text("slug").notNull().unique(),
});

export const products = pgTable(
  "products",
  {
    id: serial("id").primaryKey(),
    vendorId: integer("vendor_id")
      .notNull()
      .references(() => vendors.id, { onDelete: "cascade" }),
    categoryId: integer("category_id").references(() => categories.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    pricePaise: integer("price_paise").notNull(),
    mrpPaise: integer("mrp_paise"),
    imageUrl: text("image_url"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("products_vendor_idx").on(t.vendorId), index("products_category_idx").on(t.categoryId)],
);

export const inventory = pgTable("inventory", {
  productId: integer("product_id")
    .primaryKey()
    .references(() => products.id, { onDelete: "cascade" }),
  quantity: integer("quantity").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ───────────────────────── Orders ─────────────────────────

export const orders = pgTable("orders", {
  id: serial("id").primaryKey(),
  customerId: integer("customer_id")
    .notNull()
    .references(() => users.id),
  status: orderStatus("status").notNull().default("placed"),
  totalPaise: integer("total_paise").notNull(),
  shippingName: text("shipping_name").notNull(),
  shippingPhone: text("shipping_phone").notNull(),
  shippingAddress: text("shipping_address").notNull(),
  createdAt: createdAt(),
});

/** One customer order is split into one sub-order per vendor. */
export const vendorOrders = pgTable(
  "vendor_orders",
  {
    id: serial("id").primaryKey(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    vendorId: integer("vendor_id")
      .notNull()
      .references(() => vendors.id),
    status: vendorOrderStatus("status").notNull().default("pending"),
    subtotalPaise: integer("subtotal_paise").notNull(),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("vendor_orders_vendor_idx").on(t.vendorId)],
);

export const orderItems = pgTable("order_items", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  vendorOrderId: integer("vendor_order_id")
    .notNull()
    .references(() => vendorOrders.id, { onDelete: "cascade" }),
  productId: integer("product_id").references(() => products.id, { onDelete: "set null" }),
  // Snapshot: the order keeps the name/price it was bought at even if the product changes later.
  productName: text("product_name").notNull(),
  unitPricePaise: integer("unit_price_paise").notNull(),
  quantity: integer("quantity").notNull(),
  lineTotalPaise: integer("line_total_paise").notNull(),
});

export const payments = pgTable("payments", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  method: paymentMethod("method").notNull(),
  status: paymentStatus("status").notNull().default("pending"),
  amountPaise: integer("amount_paise").notNull(),
  reference: text("reference"),
  createdAt: createdAt(),
});

export const commissions = pgTable("commissions", {
  id: serial("id").primaryKey(),
  vendorOrderId: integer("vendor_order_id")
    .notNull()
    .unique()
    .references(() => vendorOrders.id, { onDelete: "cascade" }),
  vendorId: integer("vendor_id")
    .notNull()
    .references(() => vendors.id),
  rateBps: integer("rate_bps").notNull(),
  commissionPaise: integer("commission_paise").notNull(),
  payoutPaise: integer("payout_paise").notNull(),
  status: commissionStatus("status").notNull().default("pending"),
  settledAt: timestamp("settled_at", { withTimezone: true }),
  createdAt: createdAt(),
});

// ───────────────────────── Price comparison ─────────────────────────

export const platforms = pgTable("platforms", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  color: text("color").notNull(),
});

export const compareProducts = pgTable("compare_products", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  brand: text("brand").notNull(),
  quantity: text("quantity").notNull(),
  category: text("category").notNull(),
  imageUrl: text("image_url"),
});

export const productPrices = pgTable(
  "product_prices",
  {
    id: serial("id").primaryKey(),
    compareProductId: integer("compare_product_id")
      .notNull()
      .references(() => compareProducts.id, { onDelete: "cascade" }),
    platformId: integer("platform_id")
      .notNull()
      .references(() => platforms.id, { onDelete: "cascade" }),
    platformTitle: text("platform_title").notNull(),
    pricePaise: integer("price_paise").notNull(),
    mrpPaise: integer("mrp_paise"),
    inStock: boolean("in_stock").notNull(),
    etaMinutes: integer("eta_minutes"),
    sourceUrl: text("source_url"),
    matchScore: real("match_score"),
    scrapedAt: timestamp("scraped_at", { withTimezone: true }).notNull(),
  },
  (t) => [uniqueIndex("product_prices_product_platform_uq").on(t.compareProductId, t.platformId)],
);

// ───────────────────────── Relations (for typed joins) ─────────────────────────

export const usersRelations = relations(users, ({ one, many }) => ({
  vendor: one(vendors, { fields: [users.id], references: [vendors.userId] }),
  orders: many(orders),
}));
export const vendorsRelations = relations(vendors, ({ one, many }) => ({
  user: one(users, { fields: [vendors.userId], references: [users.id] }),
  products: many(products),
}));
export const productsRelations = relations(products, ({ one }) => ({
  vendor: one(vendors, { fields: [products.vendorId], references: [vendors.id] }),
  category: one(categories, { fields: [products.categoryId], references: [categories.id] }),
  inventory: one(inventory, { fields: [products.id], references: [inventory.productId] }),
}));
export const ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(users, { fields: [orders.customerId], references: [users.id] }),
  vendorOrders: many(vendorOrders),
  items: many(orderItems),
  payments: many(payments),
}));
export const vendorOrdersRelations = relations(vendorOrders, ({ one, many }) => ({
  order: one(orders, { fields: [vendorOrders.orderId], references: [orders.id] }),
  vendor: one(vendors, { fields: [vendorOrders.vendorId], references: [vendors.id] }),
  items: many(orderItems),
  commission: one(commissions, { fields: [vendorOrders.id], references: [commissions.vendorOrderId] }),
}));
export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }),
  vendorOrder: one(vendorOrders, { fields: [orderItems.vendorOrderId], references: [vendorOrders.id] }),
}));
export const paymentsRelations = relations(payments, ({ one }) => ({
  order: one(orders, { fields: [payments.orderId], references: [orders.id] }),
}));
export const compareProductsRelations = relations(compareProducts, ({ many }) => ({
  prices: many(productPrices),
}));
export const productPricesRelations = relations(productPrices, ({ one }) => ({
  product: one(compareProducts, { fields: [productPrices.compareProductId], references: [compareProducts.id] }),
  platform: one(platforms, { fields: [productPrices.platformId], references: [platforms.id] }),
}));

export const nowSql = sql`now()`;
