import { z } from "zod";

/** Rupees from a form ("149.50") -> integer paise (14950). */
const rupees = z.coerce
  .number({ message: "Must be a number" })
  .positive("Must be more than 0")
  .max(10_00_000, "Too large")
  .transform((r) => Math.round(r * 100));

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, "Name is too short").max(80),
    email: z.email("Enter a valid email").trim().toLowerCase(),
    password: z
      .string()
      .min(8, "At least 8 characters")
      .max(72)
      .regex(/[A-Za-z]/, "Add a letter")
      .regex(/[0-9]/, "Add a number"),
    role: z.enum(["customer", "vendor"]),
    storeName: z.string().trim().max(80).optional(),
    phone: z.string().trim().regex(/^[6-9]\d{9}$/, "10-digit Indian mobile number").optional(),
    city: z.string().trim().max(60).optional(),
  })
  .refine((v) => v.role !== "vendor" || (v.storeName && v.storeName.length >= 3), {
    message: "Store name is required for vendors",
    path: ["storeName"],
  });

export const loginSchema = z.object({
  email: z.email().trim().toLowerCase(),
  password: z.string().min(1, "Enter your password"),
});

const productFields = z.object({
  name: z.string().trim().min(3, "Name is too short").max(120),
  description: z.string().trim().max(2000),
  categoryId: z.coerce.number().int().positive("Pick a category"),
  price: rupees,
  mrp: rupees.optional(),
  stock: z.coerce.number().int().min(0, "Stock cannot be negative").max(100_000),
  imageUrl: z
    .string()
    .trim()
    .refine((v) => v === "" || v.startsWith("/") || /^https:\/\//.test(v), "Use an https:// image URL")
    .optional(),
  isActive: z.boolean().optional(),
});
/** Create: description may be left out and becomes "". */
export const productInputSchema = productFields.extend({
  description: z.string().trim().max(2000).default(""),
});
/** Update: every field optional, and NO defaults, so a field that is not sent is never overwritten. */
export const productPatchSchema = productFields.partial();

export const checkoutSchema = z.object({
  items: z
    .array(z.object({ productId: z.number().int().positive(), quantity: z.number().int().min(1).max(20) }))
    .min(1, "Cart is empty")
    .max(50),
  shippingName: z.string().trim().min(2).max(80),
  shippingPhone: z.string().trim().regex(/^[6-9]\d{9}$/, "10-digit Indian mobile number"),
  shippingAddress: z.string().trim().min(10, "Enter the full address").max(300),
  paymentMethod: z.enum(["cod", "upi", "card"]),
});
export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const vendorOrderStatusSchema = z.object({
  status: z.enum(["accepted", "shipped", "delivered", "cancelled"]),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(60),
});

export const vendorDecisionSchema = z.object({
  status: z.enum(["approved", "rejected"]),
  commissionBps: z.number().int().min(0).max(5000).optional(),
});

export const compareQuerySchema = z.object({
  q: z.string().trim().max(80).default(""),
  platforms: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(",").filter(Boolean) : [])),
  inStock: z
    .enum(["1", "0", "true", "false"])
    .optional()
    .transform((v) => v === "1" || v === "true"),
  maxPrice: z.coerce.number().positive().optional(),
  sort: z.enum(["relevance", "price_asc", "price_desc", "discount", "savings"]).default("relevance"),
  category: z.string().trim().max(60).optional(),
});

export const basketSchema = z.object({
  items: z
    .array(z.object({ slug: z.string().min(1), quantity: z.number().int().min(1).max(50) }))
    .min(1)
    .max(50),
});

export const shopQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  category: z.string().trim().max(60).optional(),
  vendor: z.string().trim().max(80).optional(),
  sort: z.enum(["newest", "price_asc", "price_desc", "name"]).default("newest"),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});
