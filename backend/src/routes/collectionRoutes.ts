import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { env } from '../config/env.js';
import { getDb } from '../db/database.js';
import { requireAdmin } from '../middleware/auth.js';
import {
  isAllowedUploadMime,
  processAndSaveFolderImage,
} from '../services/imageService.js';
import { getReviewSummaryForProduct } from './reviewRoutes.js';

export const publicCollectionRouter = Router();
export const adminCollectionRouter = Router();

interface CollectionRow {
  id: number;
  name: string;
  slug: string;
  description: string;
  desktop_banner: string;
  mobile_banner: string;
  seo_title: string;
  seo_description: string;
  display_order: number;
  is_active: number;
  created_at: string;
  updated_at: string;
}

interface ProductRow {
  id: number;
  product_code: string;
  name: string;
  slug: string;
  subtitle: string;
  description: string;
  category: string;
  product_type: string;
  price: number;
  compare_at_price: number | null;
  colors_json: string;
  sizes_json: string;
  stock_quantity: number;
  is_in_stock: number;
  is_featured: number;
  sales_count: number;
  is_active: number;
  primary_category_id: number | null;
  subcategory_id: number | null;
  badges_json: string;
  is_new_arrival: number;
  fabric: string;
  care_instructions: string;
  fit_notes: string;
  specifications_json: string;
  created_at: string;
  updated_at: string;
}

interface ProductImageRow {
  id: number;
  product_id: number;
  color_id: number | null;
  image_url: string;
  alt_text: string;
  display_order: number;
  is_primary: number;
}

interface ProductColorRow {
  id: number;
  product_id: number;
  name: string;
  hex: string;
  display_order: number;
  is_active: number;
}

interface ProductVariantRow {
  id: number;
  product_id: number;
  color_id: number;
  size_id: number;
  size_name: string;
  sku: string;
  regular_price: number;
  sale_price: number | null;
  stock_quantity: number;
  is_active: number;
}

interface CategoryLookupRow {
  id: number;
  name: string;
  slug: string;
}

function safeJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function hydrateProducts(rows: ProductRow[]) {
  if (rows.length === 0) return [];
  const db = getDb();
  const ids = rows.map((r) => r.id);
  const placeholders = ids.map(() => '?').join(',');

  const imageRows = db
    .prepare(
      `SELECT id, product_id, color_id, image_url, alt_text, display_order, is_primary
       FROM product_images
       WHERE product_id IN (${placeholders})
       ORDER BY is_primary DESC, display_order ASC, id ASC`
    )
    .all(...ids) as unknown as ProductImageRow[];

  const colorRows = db
    .prepare(
      `SELECT id, product_id, name, hex, display_order, is_active
       FROM product_colors
       WHERE product_id IN (${placeholders})
       ORDER BY display_order ASC, id ASC`
    )
    .all(...ids) as unknown as ProductColorRow[];

  const variantRows = db
    .prepare(
      `SELECT pv.id, pv.product_id, pv.color_id, pv.size_id, ps.name as size_name,
              pv.sku, pv.regular_price, pv.sale_price, pv.stock_quantity, pv.is_active
       FROM product_variants pv
       JOIN product_sizes ps ON ps.id = pv.size_id
       WHERE pv.product_id IN (${placeholders})
       ORDER BY ps.display_order ASC, pv.id ASC`
    )
    .all(...ids) as unknown as ProductVariantRow[];

  const allCats = db
    .prepare('SELECT id, name, slug FROM categories')
    .all() as unknown as CategoryLookupRow[];
  const catById = new Map(allCats.map((c) => [c.id, c]));

  const imagesByProd = new Map<number, ProductImageRow[]>();
  for (const img of imageRows) {
    const list = imagesByProd.get(img.product_id) || [];
    list.push(img);
    imagesByProd.set(img.product_id, list);
  }

  const colorsByProd = new Map<number, ProductColorRow[]>();
  for (const col of colorRows) {
    const list = colorsByProd.get(col.product_id) || [];
    list.push(col);
    colorsByProd.set(col.product_id, list);
  }

  const variantsByProd = new Map<number, ProductVariantRow[]>();
  for (const v of variantRows) {
    const list = variantsByProd.get(v.product_id) || [];
    list.push(v);
    variantsByProd.set(v.product_id, list);
  }

  return rows.map((row) => {
    const prodImgs = imagesByProd.get(row.id) || [];
    const prodColors = colorsByProd.get(row.id) || [];
    const prodVariants = variantsByProd.get(row.id) || [];

    const activeVariants = prodVariants.filter((v) => v.is_active === 1);
    const totalVariantStock = activeVariants.reduce((s, v) => s + v.stock_quantity, 0);
    const hasVariants = prodVariants.length > 0;

    // Effective display price (lowest active variant price)
    let displayPrice = Number(row.price);
    let displayCompareAt =
      row.compare_at_price !== null ? Number(row.compare_at_price) : null;

    if (activeVariants.length > 0) {
      let bestEff = Infinity;
      for (const v of activeVariants) {
        const eff = v.sale_price !== null ? Number(v.sale_price) : Number(v.regular_price);
        if (eff < bestEff) {
          bestEff = eff;
          displayPrice = eff;
          displayCompareAt =
            v.sale_price !== null && Number(v.sale_price) < Number(v.regular_price)
              ? Number(v.regular_price)
              : null;
        }
      }
    }

    const hasAnySale =
      activeVariants.some((v) => v.sale_price !== null && v.sale_price < v.regular_price) ||
      (displayCompareAt !== null && displayCompareAt > displayPrice);

    const rawBadges = safeJson<string[]>(row.badges_json || '[]', []);
    const badges = Array.from(
      new Set([
        ...(hasAnySale ? ['SALE'] : []),
        ...rawBadges,
        ...(hasVariants && totalVariantStock === 0 ? ['OUT OF STOCK'] : []),
      ])
    );

    const serializedColors = prodColors.map((c) => {
      const colorImgs = prodImgs.filter((im) => im.color_id === c.id);
      return {
        id: c.id,
        name: c.name,
        hex: c.hex,
        display_order: c.display_order,
        is_active: Boolean(c.is_active),
        images: colorImgs.map((img) => ({
          id: img.id,
          color_id: img.color_id,
          image_url: img.image_url,
          alt_text: img.alt_text || `${row.name} — ${c.name}`,
          display_order: img.display_order,
          is_primary: Boolean(img.is_primary),
        })),
      };
    });

    const fallbackImages = prodImgs.map((img) => ({
      id: img.id,
      color_id: img.color_id,
      image_url: img.image_url,
      alt_text: img.alt_text || row.name,
      display_order: img.display_order,
      is_primary: Boolean(img.is_primary),
    }));

    const primaryColorImages =
      serializedColors.find((c) => c.is_active && c.images.length > 0)?.images ||
      fallbackImages;

    const serializedVariants = prodVariants.map((v) => {
      const reg = Number(v.regular_price);
      const sal = v.sale_price !== null ? Number(v.sale_price) : null;
      const eff = sal !== null ? sal : reg;
      const discountPct =
        sal !== null && reg > sal ? Math.round(((reg - sal) / reg) * 100) : null;
      return {
        id: v.id,
        color_id: v.color_id,
        size_id: v.size_id,
        size_name: v.size_name,
        sku: v.sku,
        regular_price: reg,
        sale_price: sal,
        effective_price: eff,
        discount_percent: discountPct,
        stock_quantity: v.stock_quantity,
        is_active: Boolean(v.is_active),
        is_in_stock: Boolean(v.is_active) && v.stock_quantity > 0,
      };
    });

    const uniqueSizes = Array.from(
      new Set(
        serializedVariants.length > 0
          ? serializedVariants.filter((v) => v.is_active).map((v) => v.size_name)
          : safeJson<string[]>(row.sizes_json, [])
      )
    );

    return {
      id: row.id,
      product_code: row.product_code,
      name: row.name,
      slug: row.slug,
      subtitle: row.subtitle,
      description: row.description,
      category: row.category,
      product_type: row.product_type,
      primary_category: row.primary_category_id
        ? catById.get(row.primary_category_id) || null
        : null,
      subcategory: row.subcategory_id ? catById.get(row.subcategory_id) || null : null,
      price: displayPrice,
      compare_at_price: displayCompareAt,
      badges,
      is_new_arrival: Boolean(row.is_new_arrival),
      colors: serializedColors,
      sizes: uniqueSizes,
      variants: serializedVariants,
      stock_quantity: hasVariants ? totalVariantStock : row.stock_quantity,
      is_in_stock: hasVariants ? totalVariantStock > 0 : Boolean(row.is_in_stock),
      is_featured: Boolean(row.is_featured),
      sales_count: row.sales_count,
      is_active: Boolean(row.is_active),
      images: primaryColorImages,
      all_images: fallbackImages,
      fabric: row.fabric || '',
      care_instructions: row.care_instructions || '',
      fit_notes: row.fit_notes || '',
      specifications: safeJson<{ label: string; value: string }[]>(
        row.specifications_json || '[]',
        []
      ),
      review_summary: getReviewSummaryForProduct(row.id),
      created_at: row.created_at,
    };
  });
}

function serializeCollection(row: CollectionRow, productCount?: number) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    desktop_banner: row.desktop_banner,
    mobile_banner: row.mobile_banner,
    seo_title: row.seo_title,
    seo_description: row.seo_description,
    display_order: row.display_order,
    is_active: Boolean(row.is_active),
    ...(productCount !== undefined ? { product_count: productCount } : {}),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

// ---------------- PUBLIC ROUTES ----------------

publicCollectionRouter.get('/', (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT c.*, (
         SELECT COUNT(*) FROM collection_products cp
         JOIN products p ON p.id = cp.product_id
         WHERE cp.collection_id = c.id AND p.is_active = 1
       ) as product_count
       FROM collections c
       WHERE c.is_active = 1
       ORDER BY c.display_order ASC, c.id ASC`
    )
    .all() as unknown as (CollectionRow & { product_count: number })[];

  res.json({
    success: true,
    data: rows.map((r) => serializeCollection(r, r.product_count)),
  });
});

publicCollectionRouter.get('/:slug', (req, res) => {
  const slug = req.params.slug;
  const db = getDb();

  const collection = db
    .prepare('SELECT * FROM collections WHERE slug = ? AND is_active = 1')
    .get(slug) as unknown as CollectionRow | undefined;

  if (!collection) {
    res.status(404).json({ success: false, error: 'Collection not found.' });
    return;
  }

  // Fetch all active products in this collection to compute accurate facets & filter
  const allCollectionProducts = db
    .prepare(
      `SELECT p.*
       FROM products p
       JOIN collection_products cp ON cp.product_id = p.id
       WHERE cp.collection_id = ? AND p.is_active = 1
       ORDER BY cp.display_order ASC, p.id ASC`
    )
    .all(collection.id) as unknown as ProductRow[];

  const hydratedAll = hydrateProducts(allCollectionProducts);

  // Build facets from actual DB products in this collection
  const primaryCategoriesMap = new Map<string, { name: string; slug: string }>();
  const subcategoriesMap = new Map<string, { name: string; slug: string }>();
  const categoriesSet = new Set<string>();
  const productTypesSet = new Set<string>();
  const sizesSet = new Set<string>();
  const colorMap = new Map<string, { name: string; hex: string; count: number }>();
  let minAvailablePrice = Infinity;
  let maxAvailablePrice = 0;
  let inStockCount = 0;
  let outOfStockCount = 0;
  let onSaleCount = 0;
  let newArrivalsCount = 0;

  for (const p of hydratedAll) {
    if (p.primary_category) {
      primaryCategoriesMap.set(p.primary_category.slug, {
        name: p.primary_category.name,
        slug: p.primary_category.slug,
      });
    }
    if (p.subcategory) {
      subcategoriesMap.set(p.subcategory.slug, {
        name: p.subcategory.name,
        slug: p.subcategory.slug,
      });
    }
    if (p.category) categoriesSet.add(p.category);
    if (p.product_type) productTypesSet.add(p.product_type);
    for (const s of p.sizes) sizesSet.add(s);
    for (const c of p.colors) {
      if (!c.is_active) continue;
      const key = c.name.toLowerCase();
      const existing = colorMap.get(key);
      if (existing) existing.count += 1;
      else colorMap.set(key, { name: c.name, hex: c.hex, count: 1 });
    }
    if (p.price < minAvailablePrice) minAvailablePrice = p.price;
    if (p.price > maxAvailablePrice) maxAvailablePrice = p.price;
    if (p.is_in_stock) inStockCount += 1;
    else outOfStockCount += 1;
    if (p.badges.includes('SALE')) onSaleCount += 1;
    if (p.is_new_arrival) newArrivalsCount += 1;
  }

  // Apply query filters
  const qGender = String(req.query.primaryCategory || '').trim().toLowerCase();
  const qSubcategory = String(req.query.subcategory || '').trim().toLowerCase();
  const qCategory = String(req.query.category || '').trim().toLowerCase();
  const qType = String(req.query.productType || '').trim().toLowerCase();
  const qColor = String(req.query.color || '').trim().toLowerCase();
  const qSize = String(req.query.size || '').trim().toLowerCase();
  const qOnSale = req.query.onSale === 'true';
  const qNewArrivals = req.query.newArrivals === 'true';
  const qInStock = req.query.inStock;
  const qMinPrice = req.query.minPrice !== undefined ? Number(req.query.minPrice) : null;
  const qMaxPrice = req.query.maxPrice !== undefined ? Number(req.query.maxPrice) : null;
  const qSearch = String(req.query.q || '').trim().toLowerCase();
  const sort = String(req.query.sort || 'featured');
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(48, Math.max(1, Number(req.query.limit || 24)));

  let filtered = hydratedAll.filter((p) => {
    if (qGender && p.primary_category?.slug.toLowerCase() !== qGender) return false;
    if (qSubcategory && p.subcategory?.slug.toLowerCase() !== qSubcategory) return false;
    if (qCategory && p.category.toLowerCase() !== qCategory) return false;
    if (qType && p.product_type.toLowerCase() !== qType) return false;
    if (qColor) {
      const matchingColor = p.colors.find((c) => c.is_active && c.name.toLowerCase() === qColor);
      if (!matchingColor) return false;
      if (p.variants.length > 0 && !p.variants.some((v) => v.color_id === matchingColor.id && v.is_in_stock)) {
        return false;
      }
    }
    if (qSize) {
      if (p.variants.length > 0) {
        if (!p.variants.some((v) => v.size_name.toLowerCase() === qSize && v.is_in_stock)) return false;
      } else if (!p.sizes.some((s) => s.toLowerCase() === qSize)) {
        return false;
      }
    }
    if (qOnSale && !p.badges.includes('SALE')) return false;
    if (qNewArrivals && !p.is_new_arrival) return false;
    if (qInStock === 'true' && !p.is_in_stock) return false;
    if (qInStock === 'false' && p.is_in_stock) return false;
    if (qMinPrice !== null && Number.isFinite(qMinPrice) && p.price < qMinPrice) return false;
    if (qMaxPrice !== null && Number.isFinite(qMaxPrice) && p.price > qMaxPrice) return false;
    if (
      qSearch &&
      !p.name.toLowerCase().includes(qSearch) &&
      !p.subtitle.toLowerCase().includes(qSearch) &&
      !p.product_code.toLowerCase().includes(qSearch)
    ) {
      return false;
    }
    return true;
  });

  // Apply sorting
  filtered = [...filtered].sort((a, b) => {
    switch (sort) {
      case 'best_selling':
        return b.sales_count - a.sales_count;
      case 'newest':
        return b.id - a.id;
      case 'price_asc':
        return a.price - b.price;
      case 'price_desc':
        return b.price - a.price;
      case 'alpha_asc':
        return a.name.localeCompare(b.name);
      case 'alpha_desc':
        return b.name.localeCompare(a.name);
      case 'featured':
      default:
        return Number(b.is_featured) - Number(a.is_featured);
    }
  });

  const totalFiltered = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / limit));
  const start = (page - 1) * limit;
  const paginated = filtered.slice(start, start + limit);

  res.json({
    success: true,
    data: {
      collection: serializeCollection(collection, hydratedAll.length),
      products: paginated,
      pagination: {
        page,
        limit,
        total: totalFiltered,
        totalPages,
      },
      facets: {
        primaryCategories: Array.from(primaryCategoriesMap.values()),
        subcategories: Array.from(subcategoriesMap.values()),
        categories: Array.from(categoriesSet),
        productTypes: Array.from(productTypesSet),
        sizes: Array.from(sizesSet),
        colors: Array.from(colorMap.values()),
        priceRange: {
          min: minAvailablePrice === Infinity ? 0 : minAvailablePrice,
          max: maxAvailablePrice,
        },
        availability: {
          inStock: inStockCount,
          outOfStock: outOfStockCount,
        },
        onSaleCount,
        newArrivalsCount,
      },
    },
  });
});

// ---------------- ADMIN ROUTES ----------------

const collectionSchema = z.object({
  name: z.string().trim().min(1, 'Collection name is required').max(120),
  slug: z
    .string()
    .trim()
    .min(1, 'Slug is required')
    .max(120)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens only'),
  description: z.string().trim().max(500).optional().default(''),
  desktop_banner: z.string().trim().max(500).optional().default(''),
  mobile_banner: z.string().trim().max(500).optional().default(''),
  seo_title: z.string().trim().max(160).optional().default(''),
  seo_description: z.string().trim().max(320).optional().default(''),
  display_order: z.coerce.number().int().min(0).optional().default(0),
  is_active: z.boolean().optional().default(true),
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxUploadSizeMb * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!isAllowedUploadMime(file.mimetype)) {
      cb(new Error('Invalid file type. Allowed formats: JPG, JPEG, PNG, and WebP.'));
      return;
    }
    cb(null, true);
  },
});

adminCollectionRouter.use(requireAdmin);

adminCollectionRouter.get('/', (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT c.*, (
         SELECT COUNT(*) FROM collection_products cp WHERE cp.collection_id = c.id
       ) as product_count
       FROM collections c
       ORDER BY c.display_order ASC, c.id ASC`
    )
    .all() as unknown as (CollectionRow & { product_count: number })[];

  const assignments = db
    .prepare('SELECT collection_id, product_id FROM collection_products ORDER BY display_order ASC')
    .all() as unknown as { collection_id: number; product_id: number }[];

  const prodIdsByCol = new Map<number, number[]>();
  for (const a of assignments) {
    const arr = prodIdsByCol.get(a.collection_id) || [];
    arr.push(a.product_id);
    prodIdsByCol.set(a.collection_id, arr);
  }

  res.json({
    success: true,
    data: rows.map((r) => ({
      ...serializeCollection(r, r.product_count),
      product_ids: prodIdsByCol.get(r.id) || [],
    })),
  });
});

adminCollectionRouter.post('/', (req, res) => {
  const parsed = collectionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: parsed.error.issues[0]?.message || 'Validation failed.',
    });
    return;
  }

  const d = parsed.data;
  const db = getDb();

  const dup = db.prepare('SELECT id FROM collections WHERE slug = ?').get(d.slug);
  if (dup) {
    res.status(400).json({ success: false, error: 'A collection with this slug already exists.' });
    return;
  }

  const result = db
    .prepare(
      `INSERT INTO collections (
        name, slug, description, desktop_banner, mobile_banner,
        seo_title, seo_description, display_order, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      d.name,
      d.slug,
      d.description,
      d.desktop_banner,
      d.mobile_banner,
      d.seo_title,
      d.seo_description,
      d.display_order,
      d.is_active ? 1 : 0
    );

  const created = db
    .prepare('SELECT * FROM collections WHERE id = ?')
    .get(Number(result.lastInsertRowid)) as unknown as CollectionRow;

  res.status(201).json({ success: true, data: serializeCollection(created, 0) });
});

adminCollectionRouter.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ success: false, error: 'Invalid collection ID.' });
    return;
  }

  const parsed = collectionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: parsed.error.issues[0]?.message || 'Validation failed.',
    });
    return;
  }

  const d = parsed.data;
  const db = getDb();
  const existing = db.prepare('SELECT id FROM collections WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ success: false, error: 'Collection not found.' });
    return;
  }

  const dup = db
    .prepare('SELECT id FROM collections WHERE slug = ? AND id != ?')
    .get(d.slug, id);
  if (dup) {
    res.status(400).json({ success: false, error: 'Another collection already uses this slug.' });
    return;
  }

  db.prepare(
    `UPDATE collections SET
      name = ?, slug = ?, description = ?, desktop_banner = ?, mobile_banner = ?,
      seo_title = ?, seo_description = ?, display_order = ?, is_active = ?,
      updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    d.name,
    d.slug,
    d.description,
    d.desktop_banner,
    d.mobile_banner,
    d.seo_title,
    d.seo_description,
    d.display_order,
    d.is_active ? 1 : 0,
    id
  );

  const updated = db.prepare('SELECT * FROM collections WHERE id = ?').get(id) as unknown as CollectionRow;
  res.json({ success: true, data: serializeCollection(updated) });
});

adminCollectionRouter.patch('/:id/status', (req, res) => {
  const id = Number(req.params.id);
  const isActive = Boolean(req.body?.is_active);
  const db = getDb();
  const existing = db.prepare('SELECT id FROM collections WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ success: false, error: 'Collection not found.' });
    return;
  }

  db.prepare(`UPDATE collections SET is_active = ?, updated_at = datetime('now') WHERE id = ?`).run(
    isActive ? 1 : 0,
    id
  );

  const updated = db.prepare('SELECT * FROM collections WHERE id = ?').get(id) as unknown as CollectionRow;
  res.json({ success: true, data: serializeCollection(updated) });
});

adminCollectionRouter.put('/:id/products', (req, res) => {
  const id = Number(req.params.id);
  const productIds = z.array(z.number().int().positive()).safeParse(req.body?.productIds);
  if (!productIds.success) {
    res.status(400).json({ success: false, error: 'productIds array is required.' });
    return;
  }

  const db = getDb();
  db.exec('BEGIN;');
  try {
    db.prepare('DELETE FROM collection_products WHERE collection_id = ?').run(id);
    const ins = db.prepare(
      'INSERT INTO collection_products (collection_id, product_id, display_order) VALUES (?, ?, ?)'
    );
    productIds.data.forEach((pid, idx) => {
      ins.run(id, pid, idx);
    });
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  res.json({ success: true, data: { collection_id: id, product_ids: productIds.data } });
});

adminCollectionRouter.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT id FROM collections WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ success: false, error: 'Collection not found.' });
    return;
  }
  db.prepare('DELETE FROM collections WHERE id = ?').run(id);
  res.json({ success: true, data: { id } });
});

adminCollectionRouter.post(
  '/upload-banner',
  (req: Request, res: Response, next: NextFunction) => {
    upload.single('image')(req, res, (err: unknown) => {
      if (err) {
        const msg = err instanceof Error ? err.message : 'Upload failed.';
        res.status(400).json({ success: false, error: msg });
        return;
      }
      next();
    });
  },
  async (req: Request, res: Response) => {
    if (!req.file) {
      res.status(400).json({ success: false, error: 'No banner image provided.' });
      return;
    }
    try {
      const result = await processAndSaveFolderImage(req.file.buffer, 'banners');
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      res.status(400).json({
        success: false,
        error: err instanceof Error ? err.message : 'Image processing failed.',
      });
    }
  }
);
