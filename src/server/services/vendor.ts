import { and, desc, eq } from "drizzle-orm";
import type { z } from "zod";
import type { DB } from "../db";
import * as s from "../db/schema";
import { badRequest, notFound } from "../errors";
import type { productInputSchema, productPatchSchema } from "../validation";

type ProductInput = z.infer<typeof productInputSchema>;
type ProductPatch = z.infer<typeof productPatchSchema>;

export async function listVendorProducts(db: DB, vendorId: number) {
  return db
    .select({
      id: s.products.id,
      name: s.products.name,
      description: s.products.description,
      pricePaise: s.products.pricePaise,
      mrpPaise: s.products.mrpPaise,
      imageUrl: s.products.imageUrl,
      isActive: s.products.isActive,
      categoryId: s.products.categoryId,
      categoryName: s.categories.name,
      stock: s.inventory.quantity,
      updatedAt: s.products.updatedAt,
    })
    .from(s.products)
    .leftJoin(s.categories, eq(s.products.categoryId, s.categories.id))
    .leftJoin(s.inventory, eq(s.inventory.productId, s.products.id))
    .where(eq(s.products.vendorId, vendorId))
    .orderBy(desc(s.products.updatedAt));
}

function checkMrp(price?: number, mrp?: number) {
  if (price !== undefined && mrp !== undefined && mrp < price) {
    throw badRequest("Validation failed", [{ field: "mrp", message: "MRP cannot be lower than the selling price" }]);
  }
}

export async function createVendorProduct(db: DB, vendorId: number, input: ProductInput) {
  checkMrp(input.price, input.mrp);
  return db.transaction(async (tx) => {
    const [product] = await tx
      .insert(s.products)
      .values({
        vendorId,
        categoryId: input.categoryId,
        name: input.name,
        description: input.description,
        pricePaise: input.price,
        mrpPaise: input.mrp ?? null,
        imageUrl: input.imageUrl || null,
        isActive: input.isActive ?? true,
      })
      .returning();
    await tx.insert(s.inventory).values({ productId: product.id, quantity: input.stock });
    return product;
  });
}

/** Updates only fields that were sent; a vendor can touch only its own products. */
export async function updateVendorProduct(db: DB, vendorId: number, productId: number, patch: ProductPatch) {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.products)
      .where(and(eq(s.products.id, productId), eq(s.products.vendorId, vendorId)));
    if (!existing) throw notFound("Product not found");
    checkMrp(patch.price ?? existing.pricePaise, patch.mrp ?? existing.mrpPaise ?? undefined);

    const set: Partial<typeof s.products.$inferInsert> = { updatedAt: new Date() };
    if (patch.name !== undefined) set.name = patch.name;
    if (patch.description !== undefined) set.description = patch.description;
    if (patch.categoryId !== undefined) set.categoryId = patch.categoryId;
    if (patch.price !== undefined) set.pricePaise = patch.price;
    if (patch.mrp !== undefined) set.mrpPaise = patch.mrp;
    if (patch.imageUrl !== undefined) set.imageUrl = patch.imageUrl || null;
    if (patch.isActive !== undefined) set.isActive = patch.isActive;

    const [product] = await tx.update(s.products).set(set).where(eq(s.products.id, productId)).returning();
    if (patch.stock !== undefined) {
      await tx
        .insert(s.inventory)
        .values({ productId, quantity: patch.stock })
        .onConflictDoUpdate({ target: s.inventory.productId, set: { quantity: patch.stock, updatedAt: new Date() } });
    }
    return product;
  });
}

export async function deleteVendorProduct(db: DB, vendorId: number, productId: number) {
  const deleted = await db
    .delete(s.products)
    .where(and(eq(s.products.id, productId), eq(s.products.vendorId, vendorId)))
    .returning({ id: s.products.id });
  if (!deleted.length) throw notFound("Product not found");
  // order_items keep their name/price snapshot; product_id becomes NULL.
  return deleted[0];
}
