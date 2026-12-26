/**
 * PG-5-tracking — read-only preflight before `npm run migrate`.
 * Mirrors Drizzle runtime: pending = journal entries with `when` > last DB created_at.
 * Also reports SHA-256 hash overlap (diagnostic only — drift does not block skip).
 */
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadDotenv } from 'dotenv';
import pg from 'pg';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const backendRoot = resolve(scriptDir, '..');
const repoRoot = resolve(backendRoot, '..');
loadDotenv({ path: join(backendRoot, '.env') });
loadDotenv({ path: join(repoRoot, '.env') });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('[preflight] DATABASE_URL is required');
  process.exit(1);
}

const migrationsFolder = join(backendRoot, 'drizzle');
const journalPath = join(migrationsFolder, 'meta', '_journal.json');
const journal = JSON.parse(readFileSync(journalPath, 'utf8'));
const entries = journal.entries ?? [];

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

const pool = new pg.Pool({ connectionString });

async function main() {
  const client = await pool.connect();
  try {
    const reg = await client.query(
      `SELECT to_regclass('drizzle.__drizzle_migrations') IS NOT NULL AS exists`,
    );
    if (!reg.rows[0]?.exists) {
      console.log('[preflight] drizzle.__drizzle_migrations: MISSING');
      console.log(`[preflight] migrate would apply: ${entries.length} entries (empty DB path)`);
      process.exit(2);
    }

    const lastRow = await client.query(
      `SELECT id, hash, created_at::text AS created_at
       FROM drizzle.__drizzle_migrations
       ORDER BY created_at DESC NULLS LAST
       LIMIT 1`,
    );
    const lastCreatedAt = lastRow.rows[0]
      ? Number(lastRow.rows[0].created_at)
      : null;

    const appliedHashes = await client.query(
      `SELECT hash FROM drizzle.__drizzle_migrations`,
    );
    const appliedSet = new Set(appliedHashes.rows.map((r) => r.hash));

    const pending = [];
    const hashMatched = [];
    const missingFiles = [];

    for (const entry of entries) {
      const sqlPath = join(migrationsFolder, `${entry.tag}.sql`);
      if (!existsSync(sqlPath)) {
        missingFiles.push(entry.tag);
        continue;
      }
      const hash = sha256File(sqlPath);
      if (appliedSet.has(hash)) {
        hashMatched.push(entry.tag);
      }
      const when = Number(entry.when);
      if (lastCreatedAt === null || when > lastCreatedAt) {
        pending.push({ tag: entry.tag, idx: entry.idx, when, hash });
      }
    }

    console.log(`[preflight] journal entries: ${entries.length}`);
    console.log(`[preflight] DB rows: ${appliedSet.size}`);
    console.log(
      `[preflight] last created_at: ${lastCreatedAt ?? 'none'} (id=${lastRow.rows[0]?.id ?? 'n/a'})`,
    );
    console.log(`[preflight] hash matches HEAD files (diagnostic): ${hashMatched.length}`);
    console.log(`[preflight] pending by Drizzle rule (when > last): ${pending.length}`);

    if (missingFiles.length) {
      console.error('[preflight] missing SQL files:', missingFiles.join(', '));
      process.exit(1);
    }

    for (const p of pending) {
      console.log(`  pending idx=${p.idx} tag=${p.tag} when=${p.when}`);
    }

    if (pending.length === 0) {
      console.log('[preflight] OK — nothing to apply');
      process.exit(0);
    }

    console.log('[preflight] WARN — backup + gate before migrate');
    process.exit(0);
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('[preflight] failed', err.message);
  process.exit(1);
});