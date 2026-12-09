-- Demo product images moved from generated SVG illustrations to photos (WebP).
-- Only rows that still point at the seeded illustrations change; images set by
-- vendors and the shared placeholder are left alone.
UPDATE "compare_products"
SET "image_url" = replace("image_url", '.svg', '.webp')
WHERE "image_url" LIKE '/img/compare/%.svg';
--> statement-breakpoint
UPDATE "products"
SET "image_url" = replace("image_url", '.svg', '.webp')
WHERE "image_url" LIKE '/img/shop/%.svg'
  AND "image_url" <> '/img/shop/placeholder.svg';
