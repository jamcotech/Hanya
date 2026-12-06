import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { env } from '../config/env.js';
import { dbAll, dbGet, dbRun, dbTransaction } from '../db/adapter.js';
import { requireAdmin } from '../middleware/auth.js';
import {
  isAllowedUploadMime,
  processAndSaveFolderImage,
} from '../services/imageService.js';
import { scanAndGroupProductImages } from '../services/productImportService.js';
import { hydrateProducts } from './collectionRoutes.js';

export const publicProductRouter = Router();
export const adminProductRouter = Router();

// ---------------- PUBLIC ROUTES ----------------

publicProductRouter.get('/', async (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();

  const rows = await dbAll<Parameters<typeof hydrateProducts>[0][0]>(
    'SELECT * FROM products WHERE is_active = 1 ORDER BY id ASC'
  );

  let items = await hydrateProducts(rows);
  if (q) {
    items = items.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.product_code.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }

  res.json({ success: true, data: items });
});

publicProductRouter.get('/recommendations', async (req, res) => {
  const excludeSlug = String(req.query.excludeSlug || '').trim();
  const limit = Math.min(12, Math.max(2, Number(req.query.limit || 8)));

  const rows = await dbAll<Parameters<typeof hydrateProducts>[0][0]>(
    'SELECT * FROM products WHERE is_active = 1'
  );

  const hydrated = (await hydrateProducts(rows)).filter(
    (p) => p.is_in_stock && p.slug !== excludeSlug
  );

  // Daily deterministic seed (YYYY-MM-DD) so recommendations rotate daily
  const today = new Date().toISOString().slice(0, 10);
  const dailyScore = (id: number) => {
    const str = `${today}-${id}`;
    let hash = 2166136261;
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  };

  // Group by category & pick up to 3 per category sorted by dailyScore
  const byCategory = new Map<string, typeof hydrated>();
  for (const p of hydrated) {
    const catKey = p.primary_category?.slug || p.category || 'other';
    const arr = byCategory.get(catKey) || [];
    arr.push(p);
    byCategory.set(catKey, arr);
  }

  const picked: typeof hydrated = [];
  for (const list of byCategory.values()) {
    list.sort((a, b) => dailyScore(a.id) - dailyScore(b.id));
    picked.push(...list.slice(0, 3));
  }

  picked.sort((a, b) => dailyScore(a.id) - dailyScore(b.id));

  res.json({
    success: true,
    data: picked.slice(0, limit),
  });
});

publicProductRouter.get('/:slug', async (req, res) => {
  const slug = req.params.slug;

  const row = await dbGet<Parameters<typeof hydrateProducts>[0][0]>(
    'SELECT * FROM products WHERE slug = ? AND is_active = 1',
    [slug]
  );

  if (!row) {
    res.status(404).json({ success: false, error: 'Product not found.' });
    return;
  }

  const [product] = await hydrateProducts([row]);
  const collections = await dbAll(
    `SELECT c.id, c.name, c.slug
     FROM collections c
     JOIN collection_products cp ON cp.collection_id = c.id
     WHERE cp.product_id = ? AND c.is_active = 1`,
    [row.id]
  );

  res.json({
    success: true,
    data: {
      ...product,
      collections,
    },
  });
});

// ---------------- ADMIN ROUTES ----------------

const productImageInputSchema = z.object({
  image_url: z.string().trim().min(1),
  alt_text: z.string().trim().optional().default(''),
  display_order: z.coerce.number().int().min(0).optional().default(0),
  is_primary: z.boolean().optional().default(false),
  color_name: z.string().trim().optional().default(''),
});

const productColorInputSchema = z.object({
  name: z.string().trim().min(1),
  hex: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/),
  is_active: z.boolean().optional().default(true),
  images: z.array(productImageInputSchema).optional().default([]),
});

const productVariantInputSchema = z.object({
  color_name: z.string().trim().min(1),
  size_name: z.string().trim().min(1),
  sku: z.string().trim().min(1),
  regular_price: z.coerce.number().min(0),
  sale_price: z.coerce.number().min(0).nullable().optional().default(null),
  stock_quantity: z.coerce.number().int().min(0).default(0),
  is_active: z.boolean().optional().default(true),
});

const productSchema = z.object({
  product_code: z.string().trim().min(1, 'Product code is required').max(40),
  name: z.string().trim().min(1, 'Product name is required').max(160),
  slug: z
    .string()
    .trim()
    .min(1, 'Slug is required')
    .max(160)
    .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens'),
  subtitle: z.string().trim().max(160).optional().default(''),
  description: z.string().trim().max(1500).optional().default(''),
  category: z.string().trim().min(1).max(80).optional().default('Ready to Wear'),
  product_type: z.string().trim().min(1).max(80).optional().default('3 Piece'),
  primary_category_id: z.number().int().positive().nullable().optional().default(null),
  subcategory_id: z.number().int().positive().nullable().optional().default(null),
  price: z.coerce.number().min(0),
  compare_at_price: z.coerce.number().min(0).nullable().optional().default(null),
  badges: z.array(z.string().trim().min(1)).optional().default([]),
  is_new_arrival: z.boolean().optional().default(false),
  colors: z.array(productColorInputSchema).optional().default([]),
  sizes: z.array(z.string().trim().min(1)).optional().default([]),
  variants: z.array(productVariantInputSchema).optional().default([]),
  stock_quantity: z.coerce.number().int().min(0).optional().default(10),
  is_in_stock: z.boolean().optional().default(true),
  is_featured: z.boolean().optional().default(false),
  is_active: z.boolean().optional().default(true),
  fabric: z.string().trim().max(300).optional().default(''),
  care_instructions: z.string().trim().max(400).optional().default(''),
  fit_notes: z.string().trim().max(300).optional().default(''),
  specifications: z
    .array(z.object({ label: z.string().trim().min(1), value: z.string().trim().min(1) }))
    .optional()
    .default([]),
  images: z.array(productImageInputSchema).optional().default([]),
  collection_ids: z.array(z.number().int().positive()).optional().default([]),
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

adminProductRouter.use(requireAdmin);

adminProductRouter.get('/import-report', (_req, res) => {
  const report = scanAndGroupProductImages();
  res.json({ success: true, data: report });
});

adminProductRouter.get('/', async (_req, res) => {
  const rows = await dbAll<Parameters<typeof hydrateProducts>[0][0]>(
    'SELECT * FROM products ORDER BY id ASC'
  );

  const hydrated = await hydrateProducts(rows);
  const colLinks = await dbAll<{ product_id: number; collection_id: number }>(
    'SELECT product_id, collection_id FROM collection_products'
  );

  const colsByProd = new Map<number, number[]>();
  for (const link of colLinks) {
    const arr = colsByProd.get(link.product_id) || [];
    arr.push(link.collection_id);
    colsByProd.set(link.product_id, arr);
  }

  res.json({
    success: true,
    data: hydrated.map((p) => ({
      ...p,
      collection_ids: colsByProd.get(p.id) || [],
    })),
  });
});

async function syncProductRelations(
  productId: number,
  d: z.infer<typeof productSchema>
) {
  await dbRun('DELETE FROM product_variants WHERE product_id = ?', [productId]);
  await dbRun('DELETE FROM product_images WHERE product_id = ?', [productId]);
  await dbRun('DELETE FROM product_colors WHERE product_id = ?', [productId]);

  const colorIdByName = new Map<string, number>();

  for (let cIdx = 0; cIdx < d.colors.length; cIdx += 1) {
    const col = d.colors[cIdx];
    const colorRes = await dbRun(
      'INSERT INTO product_colors (product_id, name, hex, display_order, is_active) VALUES (?, ?, ?, ?, ?)',
      [productId, col.name, col.hex, cIdx, col.is_active ? 1 : 0]
    );
    const cid = Number(colorRes.lastInsertRowid);
    colorIdByName.set(col.name.toLowerCase(), cid);

    const hasPrimary = col.images.some((i) => i.is_primary);
    for (let idx = 0; idx < col.images.length; idx += 1) {
      const img = col.images[idx];
      await dbRun(
        `INSERT INTO product_images (product_id, color_id, image_url, alt_text, display_order, is_primary)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          productId,
          cid,
          img.image_url,
          img.alt_text || `${d.name} — ${col.name}`,
          img.display_order ?? idx,
          (hasPrimary ? img.is_primary : idx === 0) ? 1 : 0,
        ]
      );
    }
  }

  // Fallback top-level images if provided outside color galleries
  if (d.images.length > 0 && d.colors.every((c) => c.images.length === 0)) {
    const firstCid = Array.from(colorIdByName.values())[0] ?? null;
    const hasPrimary = d.images.some((i) => i.is_primary);
    for (let idx = 0; idx < d.images.length; idx += 1) {
      const img = d.images[idx];
      const targetCid = img.color_name
        ? colorIdByName.get(img.color_name.toLowerCase()) ?? firstCid
        : firstCid;
      await dbRun(
        `INSERT INTO product_images (product_id, color_id, image_url, alt_text, display_order, is_primary)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          productId,
          targetCid,
          img.image_url,
          img.alt_text || d.name,
          img.display_order ?? idx,
          (hasPrimary ? img.is_primary : idx === 0) ? 1 : 0,
        ]
      );
    }
  }

  // Insert normalized color x size variants
  for (const v of d.variants) {
    const colorId = colorIdByName.get(v.color_name.toLowerCase());
    if (!colorId) continue;
    let sizeRow = await dbGet<{ id: number }>(
      'SELECT id FROM product_sizes WHERE lower(name) = lower(?)',
      [v.size_name]
    );
    if (!sizeRow) {
      const sizeRes = await dbRun(
        'INSERT INTO product_sizes (name, display_order, is_active) VALUES (?, 99, 1)',
        [v.size_name]
      );
      sizeRow = { id: Number(sizeRes.lastInsertRowid) };
    }
    await dbRun(
      `INSERT INTO product_variants (
        product_id, color_id, size_id, sku, regular_price, sale_price, stock_quantity, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        productId,
        colorId,
        sizeRow.id,
        v.sku,
        v.regular_price,
        v.sale_price,
        v.stock_quantity,
        v.is_active ? 1 : 0,
      ]
    );
  }

  await dbRun('DELETE FROM collection_products WHERE product_id = ?', [productId]);
  for (const cid of d.collection_ids) {
    await dbRun(
      'INSERT OR IGNORE INTO collection_products (collection_id, product_id, display_order) VALUES (?, ?, 0)',
      [cid, productId]
    );
  }
}

adminProductRouter.post('/', async (req, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: parsed.error.issues[0]?.message || 'Validation failed.',
    });
    return;
  }

  const d = parsed.data;

  try {
    const productId = await dbTransaction(async () => {
      const result = await dbRun(
        `INSERT INTO products (
          product_code, name, slug, subtitle, description, category, product_type,
          primary_category_id, subcategory_id, price, compare_at_price,
          colors_json, sizes_json, badges_json, is_new_arrival,
          fabric, care_instructions, fit_notes, specifications_json,
          stock_quantity, is_in_stock, is_featured, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          d.product_code,
          d.name,
          d.slug,
          d.subtitle,
          d.description,
          d.category,
          d.product_type,
          d.primary_category_id,
          d.subcategory_id,
          d.price,
          d.compare_at_price,
          JSON.stringify(d.colors.map((c) => ({ name: c.name, hex: c.hex }))),
          JSON.stringify(d.sizes),
          JSON.stringify(d.badges),
          d.is_new_arrival ? 1 : 0,
          d.fabric,
          d.care_instructions,
          d.fit_notes,
          JSON.stringify(d.specifications),
          d.stock_quantity,
          d.is_in_stock ? 1 : 0,
          d.is_featured ? 1 : 0,
          d.is_active ? 1 : 0,
        ]
      );

      const newId = Number(result.lastInsertRowid);
      await syncProductRelations(newId, d);
      return newId;
    });

    const created = await dbGet<Parameters<typeof hydrateProducts>[0][0]>(
      'SELECT * FROM products WHERE id = ?',
      [productId]
    );
    if (!created) {
      res.status(500).json({ success: false, error: 'Failed to load created product.' });
      return;
    }
    const [hydrated] = await hydrateProducts([created]);
    res.status(201).json({
      success: true,
      data: { ...hydrated, collection_ids: d.collection_ids },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to create product.';
    res.status(400).json({ success: false, error: msg });
  }
});

adminProductRouter.put('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: parsed.error.issues[0]?.message || 'Validation failed.',
    });
    return;
  }

  const d = parsed.data;
  const existing = await dbGet<{ id: number }>('SELECT id FROM products WHERE id = ?', [id]);
  if (!existing) {
    res.status(404).json({ success: false, error: 'Product not found.' });
    return;
  }

  try {
    await dbTransaction(async () => {
      await dbRun(
        `UPDATE products SET
          product_code = ?, name = ?, slug = ?, subtitle = ?, description = ?,
          category = ?, product_type = ?, primary_category_id = ?, subcategory_id = ?,
          price = ?, compare_at_price = ?, colors_json = ?, sizes_json = ?,
          badges_json = ?, is_new_arrival = ?, fabric = ?, care_instructions = ?,
          fit_notes = ?, specifications_json = ?, stock_quantity = ?,
          is_in_stock = ?, is_featured = ?, is_active = ?, updated_at = datetime('now')
         WHERE id = ?`,
        [
          d.product_code,
          d.name,
          d.slug,
          d.subtitle,
          d.description,
          d.category,
          d.product_type,
          d.primary_category_id,
          d.subcategory_id,
          d.price,
          d.compare_at_price,
          JSON.stringify(d.colors.map((c) => ({ name: c.name, hex: c.hex }))),
          JSON.stringify(d.sizes),
          JSON.stringify(d.badges),
          d.is_new_arrival ? 1 : 0,
          d.fabric,
          d.care_instructions,
          d.fit_notes,
          JSON.stringify(d.specifications),
          d.stock_quantity,
          d.is_in_stock ? 1 : 0,
          d.is_featured ? 1 : 0,
          d.is_active ? 1 : 0,
          id,
        ]
      );

      await syncProductRelations(id, d);
    });

    const updated = await dbGet<Parameters<typeof hydrateProducts>[0][0]>(
      'SELECT * FROM products WHERE id = ?',
      [id]
    );
    if (!updated) {
      res.status(404).json({ success: false, error: 'Product not found.' });
      return;
    }
    const [hydrated] = await hydrateProducts([updated]);
    res.json({
      success: true,
      data: { ...hydrated, collection_ids: d.collection_ids },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to update product.';
    res.status(400).json({ success: false, error: msg });
  }
});

adminProductRouter.delete('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const existing = await dbGet<{ id: number }>('SELECT id FROM products WHERE id = ?', [id]);
  if (!existing) {
    res.status(404).json({ success: false, error: 'Product not found.' });
    return;
  }
  await dbRun('DELETE FROM products WHERE id = ?', [id]);
  res.json({ success: true, data: { id } });
});

adminProductRouter.post(
  '/upload-image',
  (req: Request, res: Response, next: NextFunction) => {
    upload.single('image')(req, res, (err: unknown) => {
      if (err) {
        res.status(400).json({
          success: false,
          error: err instanceof Error ? err.message : 'Upload failed.',
        });
        return;
      }
      next();
    });
  },
  async (req: Request, res: Response) => {
    if (!req.file) {
      res.status(400).json({ success: false, error: 'No product image provided.' });
      return;
    }
    try {
      const result = await processAndSaveFolderImage(req.file.buffer, 'products');
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      res.status(400).json({
        success: false,
        error: err instanceof Error ? err.message : 'Image processing failed.',
      });
    }
  }
);
