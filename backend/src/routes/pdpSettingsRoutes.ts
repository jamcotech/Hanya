import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAdmin } from '../middleware/auth.js';

export const publicPdpRouter = Router();
export const adminPdpRouter = Router();

interface PdpSettingsRow {
  id: number;
  delivery_enabled: number;
  delivery_text: string;
  delivery_subtext: string;
  assurances_json: string;
  updated_at: string;
}

interface AssuranceItem {
  id: string;
  title: string;
  description: string;
  icon: string;
  enabled: boolean;
  display_order: number;
}

function safeAssurances(raw: string): AssuranceItem[] {
  try {
    return (JSON.parse(raw) as AssuranceItem[]).sort(
      (a, b) => a.display_order - b.display_order
    );
  } catch {
    return [];
  }
}

publicPdpRouter.get('/', (_req, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM pdp_settings WHERE id = 1')
    .get() as unknown as PdpSettingsRow | undefined;

  if (!row) {
    res.status(404).json({ success: false, error: 'PDP settings not initialized.' });
    return;
  }

  res.json({
    success: true,
    data: {
      delivery_enabled: Boolean(row.delivery_enabled),
      delivery_text: row.delivery_text,
      delivery_subtext: row.delivery_subtext,
      assurances: safeAssurances(row.assurances_json).filter((a) => a.enabled),
    },
  });
});

const assuranceSchema = z.object({
  id: z.string().trim().min(1),
  title: z.string().trim().min(1).max(60),
  description: z.string().trim().max(160),
  icon: z.enum(['shield-check', 'truck', 'headphones', 'lock', 'award', 'refresh-cw']),
  enabled: z.boolean(),
  display_order: z.coerce.number().int().min(0),
});

const updatePdpSchema = z.object({
  delivery_enabled: z.boolean(),
  delivery_text: z.string().trim().max(160),
  delivery_subtext: z.string().trim().max(240),
  assurances: z.array(assuranceSchema).max(6),
});

adminPdpRouter.use(requireAdmin);

adminPdpRouter.get('/', (_req, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM pdp_settings WHERE id = 1')
    .get() as unknown as PdpSettingsRow | undefined;

  if (!row) {
    res.status(404).json({ success: false, error: 'PDP settings not initialized.' });
    return;
  }

  res.json({
    success: true,
    data: {
      delivery_enabled: Boolean(row.delivery_enabled),
      delivery_text: row.delivery_text,
      delivery_subtext: row.delivery_subtext,
      assurances: safeAssurances(row.assurances_json),
      updated_at: row.updated_at,
    },
  });
});

adminPdpRouter.put('/', (req, res) => {
  const parsed = updatePdpSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: parsed.error.issues[0]?.message || 'Validation failed.',
    });
    return;
  }

  const d = parsed.data;
  const db = getDb();
  db.prepare(
    `UPDATE pdp_settings SET
      delivery_enabled = ?,
      delivery_text = ?,
      delivery_subtext = ?,
      assurances_json = ?,
      updated_at = datetime('now')
     WHERE id = 1`
  ).run(
    d.delivery_enabled ? 1 : 0,
    d.delivery_text,
    d.delivery_subtext,
    JSON.stringify(d.assurances)
  );

  const updated = db
    .prepare('SELECT * FROM pdp_settings WHERE id = 1')
    .get() as unknown as PdpSettingsRow;

  res.json({
    success: true,
    data: {
      delivery_enabled: Boolean(updated.delivery_enabled),
      delivery_text: updated.delivery_text,
      delivery_subtext: updated.delivery_subtext,
      assurances: safeAssurances(updated.assurances_json),
      updated_at: updated.updated_at,
    },
  });
});
