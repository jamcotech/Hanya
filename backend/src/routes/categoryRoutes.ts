import { Router } from 'express';
import { z } from 'zod';
import { dbAll, dbGet, dbRun } from '../db/adapter.js';
import { requireAdmin } from '../middleware/auth.js';

export const publicCategoryRouter = Router();
export const adminCategoryRouter = Router();

interface CategoryRow {
  id: number;
  name: string;
  slug: string;
  parent_id: number | null;
  display_order: number;
  is_active: number;
  created_at: string;
}

publicCategoryRouter.get('/', async (_req, res) => {
  const rows = await dbAll<CategoryRow>(
    'SELECT * FROM categories WHERE is_active = 1 ORDER BY parent_id ASC, display_order ASC, id ASC'
  );

  const parents = rows
    .filter((r) => r.parent_id === null)
    .map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      display_order: p.display_order,
      subcategories: rows
        .filter((c) => c.parent_id === p.id)
        .map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          parent_id: c.parent_id,
          display_order: c.display_order,
        })),
    }));

  res.json({ success: true, data: parents });
});

publicCategoryRouter.get('/sizes', async (_req, res) => {
  const sizes = await dbAll(
    'SELECT id, name, display_order FROM product_sizes WHERE is_active = 1 ORDER BY display_order ASC, id ASC'
  );
  res.json({ success: true, data: sizes });
});

// ---------------- ADMIN CATEGORY & SIZE ROUTES ----------------

const categorySchema = z.object({
  name: z.string().trim().min(1).max(80),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9-]+$/),
  parent_id: z.number().int().positive().nullable().optional().default(null),
  display_order: z.coerce.number().int().min(0).optional().default(0),
  is_active: z.boolean().optional().default(true),
});

adminCategoryRouter.use(requireAdmin);

adminCategoryRouter.get('/', async (_req, res) => {
  const rows = await dbAll<CategoryRow>(
    'SELECT * FROM categories ORDER BY COALESCE(parent_id, 0) ASC, display_order ASC, id ASC'
  );
  res.json({
    success: true,
    data: rows.map((r) => ({ ...r, is_active: Boolean(r.is_active) })),
  });
});

adminCategoryRouter.post('/', async (req, res) => {
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.issues[0]?.message || 'Invalid category.' });
    return;
  }
  const d = parsed.data;
  try {
    const resDb = await dbRun(
      'INSERT INTO categories (name, slug, parent_id, display_order, is_active) VALUES (?, ?, ?, ?, ?)',
      [d.name, d.slug, d.parent_id, d.display_order, d.is_active ? 1 : 0]
    );
    const created = await dbGet<CategoryRow>('SELECT * FROM categories WHERE id = ?', [Number(resDb.lastInsertRowid)]);
    if (!created) {
      res.status(500).json({ success: false, error: 'Failed to load created category.' });
      return;
    }
    res.status(201).json({ success: true, data: { ...created, is_active: Boolean(created.is_active) } });
  } catch (err) {
    res.status(400).json({ success: false, error: err instanceof Error ? err.message : 'Failed to create category.' });
  }
});

adminCategoryRouter.put('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.issues[0]?.message || 'Invalid category.' });
    return;
  }
  const d = parsed.data;
  await dbRun(
    'UPDATE categories SET name = ?, slug = ?, parent_id = ?, display_order = ?, is_active = ? WHERE id = ?',
    [d.name, d.slug, d.parent_id, d.display_order, d.is_active ? 1 : 0, id]
  );
  const updated = await dbGet<CategoryRow>('SELECT * FROM categories WHERE id = ?', [id]);
  if (!updated) {
    res.status(404).json({ success: false, error: 'Category not found.' });
    return;
  }
  res.json({ success: true, data: { ...updated, is_active: Boolean(updated.is_active) } });
});

adminCategoryRouter.delete('/:id', async (req, res) => {
  const id = Number(req.params.id);
  await dbRun('DELETE FROM categories WHERE id = ?', [id]);
  res.json({ success: true, data: { id } });
});

adminCategoryRouter.get('/sizes', async (_req, res) => {
  const sizes = await dbAll('SELECT * FROM product_sizes ORDER BY display_order ASC, id ASC');
  res.json({ success: true, data: sizes });
});

adminCategoryRouter.post('/sizes', async (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ success: false, error: 'Size name is required.' });
    return;
  }
  const max = await dbGet<{ m: number }>('SELECT COALESCE(MAX(display_order), -1) as m FROM product_sizes');
  try {
    const r = await dbRun('INSERT INTO product_sizes (name, display_order, is_active) VALUES (?, ?, 1)', [
      name,
      Number(max?.m ?? -1) + 1,
    ]);
    const created = await dbGet('SELECT * FROM product_sizes WHERE id = ?', [Number(r.lastInsertRowid)]);
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    res.status(400).json({ success: false, error: err instanceof Error ? err.message : 'Size already exists.' });
  }
});
