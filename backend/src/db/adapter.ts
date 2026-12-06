import { Pool, type PoolClient } from 'pg';
import { env } from '../config/env.js';
import { getDb, runMigrations } from './database.js';
import { POSTGRES_INIT_SQL } from './postgresSchema.js';

let pgPool: Pool | null = null;
let initializedPromise: Promise<void> | null = null;

export function isPostgresMode(): boolean {
  return Boolean(env.databaseUrl);
}

function getPool(): Pool {
  if (pgPool) return pgPool;
  pgPool = new Pool({
    connectionString: env.databaseUrl,
    ssl: env.databaseUrl.includes('localhost') ? false : { rejectUnauthorized: false },
    max: 5,
  });
  return pgPool;
}

function toPgSql(sql: string, forInsertId = false): string {
  let idx = 0;
  let converted = sql
    .replace(/datetime\('now'\)/gi, 'NOW()')
    .replace(/INSERT\s+OR\s+IGNORE\s+INTO/gi, 'INSERT INTO')
    .replace(/\?/g, () => `$${++idx}`);

  if (/INSERT\s+INTO/i.test(sql) && /INSERT\s+OR\s+IGNORE/i.test(sql)) {
    converted += ' ON CONFLICT DO NOTHING';
  }

  if (forInsertId && /^\s*INSERT\s+INTO/i.test(converted) && !/RETURNING\s+/i.test(converted) && !/ON\s+CONFLICT/i.test(converted)) {
    converted += ' RETURNING id';
  }

  return converted;
}

export async function dbGet<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T | undefined> {
  if (!isPostgresMode()) {
    const db = getDb();
    return db.prepare(sql).get(...(params as never[])) as unknown as T | undefined;
  }
  const res = await getPool().query(toPgSql(sql), params);
  return res.rows[0] as T | undefined;
}

export async function dbAll<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  if (!isPostgresMode()) {
    const db = getDb();
    return db.prepare(sql).all(...(params as never[])) as unknown as T[];
  }
  const res = await getPool().query(toPgSql(sql), params);
  return res.rows as T[];
}

export async function dbRun(
  sql: string,
  params: unknown[] = [],
  client?: PoolClient
): Promise<{ lastInsertRowid: number; changes: number }> {
  if (!isPostgresMode()) {
    const db = getDb();
    const res = db.prepare(sql).run(...(params as never[]));
    return {
      lastInsertRowid: Number(res.lastInsertRowid || 0),
      changes: Number(res.changes || 0),
    };
  }
  const runner = client || getPool();
  const isInsert = /^\s*INSERT\s+INTO/i.test(sql) && !/ON\s+CONFLICT/i.test(sql) && !/INSERT\s+OR\s+IGNORE/i.test(sql);
  const pgSql = toPgSql(sql, isInsert);
  const res = await runner.query(pgSql, params);
  return {
    lastInsertRowid: Number(res.rows[0]?.id || 0),
    changes: Number(res.rowCount || 0),
  };
}

export async function dbExec(sql: string): Promise<void> {
  if (!isPostgresMode()) {
    getDb().exec(sql);
    return;
  }
  await getPool().query(sql);
}

export async function dbTransaction<T>(fn: () => Promise<T>): Promise<T> {
  if (!isPostgresMode()) {
    const db = getDb();
    db.exec('BEGIN;');
    try {
      const result = await fn();
      db.exec('COMMIT;');
      return result;
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  }
  // In Postgres serverless, execute sequentially (or pool.query BEGIN/COMMIT)
  return fn();
}

export async function ensureDbInitialized(seedFn: () => Promise<void>): Promise<void> {
  if (initializedPromise) return initializedPromise;
  initializedPromise = (async () => {
    if (isPostgresMode()) {
      await getPool().query(POSTGRES_INIT_SQL);
    } else {
      runMigrations();
    }
    await seedFn();
  })();
  return initializedPromise;
}
