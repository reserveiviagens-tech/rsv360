/** PG5 Frente 2 — concurrent rate limit against disposable PostgreSQL. */
/**
 * @jest-environment node
 */
import { execFileSync, spawnSync } from 'child_process';
import { randomBytes } from 'crypto';
import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';

/** Authoritative auth DDL for backend rate limits (G4 smoke / API contract). */
const G4_AUTH_SMOKE_DDL = path.resolve(__dirname, '../../../../database/g4-auth-smoke-tables.sql');

const container = `rsv360-rl-atomic-${randomBytes(4).toString('hex')}`;
const LOGIN_MAX_PROD = 5;

type RateLimitOutcome = {
  allowed: boolean;
  remainingAttempts?: number;
  blockedUntil?: Date;
};

async function concurrentGate<T>(count: number, worker: () => Promise<T>): Promise<T[]> {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const tasks = Array.from({ length: count }, async () => {
    await gate;
    return worker();
  });
  release();
  return Promise.all(tasks);
}

describe('PG5 Frente 2 — checkRateLimit atomicity (PostgreSQL)', () => {
  jest.setTimeout(120000);
  const originalEnv = { ...process.env };
  let pool: Pool;
  let started = false;

  beforeAll(async () => {
    execFileSync(
      'docker',
      [
        'run',
        '--detach',
        '--rm',
        '--name',
        container,
        '-e',
        'POSTGRES_HOST_AUTH_METHOD=trust',
        '-e',
        'POSTGRES_DB=rl_atomic_test',
        '-p',
        '127.0.0.1::5432',
        'postgres:16-alpine',
      ],
      { stdio: 'pipe' }
    );
    started = true;
    const mapping = execFileSync('docker', ['port', container, '5432/tcp'], { encoding: 'utf8' }).trim();
    const port = Number(mapping.split('\n')[0].trim().split(':').pop());
    if (!port || [5432, 5433].includes(port)) throw new Error('Unexpected test database port');

    process.env.DATABASE_URL = `postgresql://postgres@127.0.0.1:${port}/rl_atomic_test`;
    process.env.NODE_ENV = 'production';
    delete process.env.AUTH_RATE_LIMIT_MEMORY;
    delete process.env.REDIS_DISABLED;

    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    let ready = false;
    for (let i = 0; i < 100 && !ready; i++) {
      try {
        await pool.query('SELECT 1');
        ready = true;
      } catch {
        await new Promise((r) => setTimeout(r, 300));
      }
    }
    if (!ready) throw new Error('Ephemeral database did not start');

    const ddl = fs.readFileSync(G4_AUTH_SMOKE_DDL, 'utf8');
    await pool.query(ddl);
    await pool.query("SET TIME ZONE 'UTC'");
  });

  afterAll(async () => {
    const { endPoolForTests } = require('../../api/v1/auth/refresh-token.service');
    await endPoolForTests();
    await pool?.end();
    if (started) spawnSync('docker', ['rm', '--force', container], { stdio: 'pipe' });
    process.env = { ...originalEnv };
    jest.resetModules();
  });

  beforeEach(async () => {
    await pool.query('DELETE FROM auth_rate_limits');
    jest.resetModules();
    const { endPoolForTests } = require('../../api/v1/auth/refresh-token.service');
    await endPoolForTests();
  });

  function loadCheckRateLimit() {
    jest.resetModules();
    const { checkRateLimit } = require('../../api/v1/auth/rate-limit.service');
    return checkRateLimit;
  }

  function delay(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Poll pg_stat_activity until another backend is blocked on a row lock
   * for auth_rate_limits (deterministic sync; avoids fixed sleep assumptions).
   */
  async function waitForPeerLockWait(holderPid: number, timeoutMs = 15000): Promise<number> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const { rows } = await pool.query<{ pid: number; wait_event_type: string | null; query: string }>(
        `SELECT pid, wait_event_type, COALESCE(query, '') AS query
         FROM pg_stat_activity
         WHERE datname = current_database()
           AND pid <> $1
           AND pid <> pg_backend_pid()
           AND backend_type = 'client backend'`,
        [holderPid]
      );
      const blocked = rows.find(
        (row) => row.wait_event_type === 'Lock' && row.query.includes('auth_rate_limits')
      );
      if (blocked) return blocked.pid;
      await delay(25);
    }
    throw new Error('Timed out waiting for peer backend blocked on auth_rate_limits lock');
  }

  it('RL-ATOMIC-00 — unique constraint (identifier, identifier_type, action)', async () => {
    const { rows } = await pool.query<{ attname: string }>(`
      SELECT a.attname
      FROM pg_constraint c
      JOIN pg_class t ON c.conrelid = t.oid
      JOIN LATERAL unnest(c.conkey) WITH ORDINALITY AS cols(attnum, ord) ON true
      JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = cols.attnum AND NOT a.attisdropped
      WHERE t.relname = 'auth_rate_limits'
        AND c.contype = 'u'
        AND c.conname = 'unique_rate_limit'
      ORDER BY cols.ord
    `);
    expect(rows.map((r) => r.attname)).toEqual(['identifier', 'identifier_type', 'action']);
  });

  it('RL-ATOMIC-00b — versioned G4 DDL file declares unique_rate_limit on three columns', () => {
    const ddl = fs.readFileSync(G4_AUTH_SMOKE_DDL, 'utf8');
    expect(ddl).toMatch(
      /CONSTRAINT unique_rate_limit UNIQUE\s*\(\s*identifier\s*,\s*identifier_type\s*,\s*action\s*\)/i
    );
  });

  it('RL-ATOMIC-00c — live columns match G4 TIMESTAMP (without time zone)', async () => {
    const { rows } = await pool.query<{
      column_name: string;
      data_type: string;
    }>(`
      SELECT column_name, data_type
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'auth_rate_limits'
        AND column_name IN ('last_attempt_at', 'blocked_until')
      ORDER BY column_name
    `);
    expect(rows).toEqual([
      { column_name: 'blocked_until', data_type: 'timestamp without time zone' },
      { column_name: 'last_attempt_at', data_type: 'timestamp without time zone' },
    ]);
  });

  async function rowFor(id: string, type: string, action: string) {
    const { rows } = await pool.query(
      `SELECT attempt_count, blocked_until FROM auth_rate_limits
       WHERE identifier = $1 AND identifier_type = $2 AND action = $3`,
      [id, type, action]
    );
    return rows[0] as { attempt_count: number; blocked_until: Date | null } | undefined;
  }

  it('RL-ATOMIC-01 — concurrent burst same user/action', async () => {
    const checkRateLimit = loadCheckRateLimit();
    const results = await concurrentGate<RateLimitOutcome>(24, () =>
      checkRateLimit('burst@example.test', 'email', 'login')
    );
    const allowed = results.filter((r) => r.allowed).length;
    expect(allowed).toBe(LOGIN_MAX_PROD);
    const row = await rowFor('burst@example.test', 'email', 'login');
    expect(row).toBeDefined();
    expect(row!.attempt_count).toBe(LOGIN_MAX_PROD);
    expect(row!.blocked_until).not.toBeNull();
  });

  it('RL-ATOMIC-02 — no lost increments under concurrency', async () => {
    const checkRateLimit = loadCheckRateLimit();
    const results = await concurrentGate<RateLimitOutcome>(12, () =>
      checkRateLimit('nolost@example.test', 'email', 'login')
    );
    const allowed = results.filter((r) => r.allowed).length;
    const row = await rowFor('nolost@example.test', 'email', 'login');
    expect(allowed).toBe(LOGIN_MAX_PROD);
    expect(row!.attempt_count).toBe(allowed);
  });

  it('RL-ATOMIC-03 — blocks exactly at configured max', async () => {
    const checkRateLimit = loadCheckRateLimit();
    const allowed: boolean[] = [];
    for (let i = 0; i < LOGIN_MAX_PROD + 2; i += 1) {
      const r = await checkRateLimit('edge@example.test', 'email', 'login');
      allowed.push(r.allowed);
    }
    expect(allowed.filter(Boolean).length).toBe(LOGIN_MAX_PROD);
    expect(allowed[LOGIN_MAX_PROD]).toBe(false);
  });

  it('RL-ATOMIC-04 — window reset under concurrent calls', async () => {
    const checkRateLimit = loadCheckRateLimit();
    await pool.query(
      `INSERT INTO auth_rate_limits (identifier, identifier_type, action, attempt_count, last_attempt_at)
       VALUES ($1, 'email', 'login', $2, TIMESTAMPTZ '2000-01-01T00:00:00Z')`,
      ['window@example.test', LOGIN_MAX_PROD]
    );
    const results = await concurrentGate<RateLimitOutcome>(10, () =>
      checkRateLimit('window@example.test', 'email', 'login')
    );
    const allowed = results.filter((r) => r.allowed).length;
    expect(allowed).toBe(LOGIN_MAX_PROD);
  });

  it('RL-ATOMIC-05 — isolation between users', async () => {
    const checkRateLimit = loadCheckRateLimit();
    await Promise.all([
      concurrentGate<RateLimitOutcome>(10, () => checkRateLimit('user-a@test', 'email', 'login')),
      concurrentGate<RateLimitOutcome>(10, () => checkRateLimit('user-b@test', 'email', 'login')),
    ]);
    const rowA = await rowFor('user-a@test', 'email', 'login');
    const rowB = await rowFor('user-b@test', 'email', 'login');
    expect(rowA!.attempt_count).toBe(LOGIN_MAX_PROD);
    expect(rowB!.attempt_count).toBe(LOGIN_MAX_PROD);
  });

  it('RL-ATOMIC-06 — isolation between actions', async () => {
    const checkRateLimit = loadCheckRateLimit();
    const results = await concurrentGate<RateLimitOutcome>(10, () =>
      checkRateLimit('10.0.0.1', 'ip', 'login')
    );
    expect(results.filter((r) => r.allowed).length).toBe(LOGIN_MAX_PROD);
    await pool.query('DELETE FROM auth_rate_limits WHERE identifier = $1', ['10.0.0.1']);
    const verifyResults = await concurrentGate<RateLimitOutcome>(10, () =>
      checkRateLimit('tok-hash', 'temp_token', '2fa-verify')
    );
    expect(verifyResults.filter((r) => r.allowed).length).toBe(LOGIN_MAX_PROD);
  });

  it('RL-ATOMIC-07 — concurrent first insert same key', async () => {
    const checkRateLimit = loadCheckRateLimit();
    const results = await concurrentGate<RateLimitOutcome>(16, () =>
      checkRateLimit('new-key@test', 'email', 'login')
    );
    expect(results.filter((r) => r.allowed).length).toBe(LOGIN_MAX_PROD);
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS c FROM auth_rate_limits WHERE identifier = $1`,
      ['new-key@test']
    );
    expect(rows[0].c).toBe(1);
  });

  it('RL-ATOMIC-08 — recovery after block expiry', async () => {
    const checkRateLimit = loadCheckRateLimit();
    for (let i = 0; i < LOGIN_MAX_PROD; i += 1) {
      await checkRateLimit('unblock@test', 'email', 'login');
    }
    const blocked = await checkRateLimit('unblock@test', 'email', 'login');
    expect(blocked.allowed).toBe(false);
    await pool.query(
      `UPDATE auth_rate_limits
       SET blocked_until = NULL, attempt_count = 1, last_attempt_at = TIMESTAMPTZ '2000-01-01T00:00:00Z'
       WHERE identifier = $1`,
      ['unblock@test']
    );
    const after = await checkRateLimit('unblock@test', 'email', 'login');
    expect(after.allowed).toBe(true);
  });

  it('RL-ATOMIC-09 — PostgreSQL unavailable fail-closed', async () => {
    const saved = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    jest.resetModules();
    const { checkRateLimit: checkOff } = require('../../api/v1/auth/rate-limit.service');
    const result = await checkOff('x@y.z', 'email', 'login');
    expect(result.allowed).toBe(false);
    expect(result.storeUnavailable).toBe(true);
    process.env.DATABASE_URL = saved;
    jest.resetModules();
  });

  it('RL-ATOMIC-10 — memory fallback only when explicitly allowed', async () => {
    const goodUrl = process.env.DATABASE_URL as string;
    await require('../../api/v1/auth/refresh-token.service').endPoolForTests();
    process.env.DATABASE_URL = 'postgresql://postgres@127.0.0.1:1/unreachable_db';
    process.env.NODE_ENV = 'production';
    delete process.env.AUTH_RATE_LIMIT_MEMORY;
    jest.resetModules();
    const { enforceTwoFactorSetupRateLimit } = require('../../api/v1/auth/rate-limit.service');
    const denied = await enforceTwoFactorSetupRateLimit(99);
    expect(denied.allowed).toBe(false);
    expect(denied.storeUnavailable).toBe(true);

    process.env.AUTH_RATE_LIMIT_MEMORY = 'true';
    jest.resetModules();
    require('../../api/v1/auth/memory-rate-limit').clearMemoryRateLimitStore();
    const { enforceTwoFactorSetupRateLimit: setupMem } = require('../../api/v1/auth/rate-limit.service');
    const ok = await setupMem(99);
    expect(ok.allowed).toBe(true);

    delete process.env.AUTH_RATE_LIMIT_MEMORY;
    process.env.DATABASE_URL = goodUrl;
    await require('../../api/v1/auth/refresh-token.service').endPoolForTests();
  });

  it('RL-ATOMIC-12 — concurrent check waits on row lock then completes', async () => {
    const checkRateLimit = loadCheckRateLimit();
    await pool.query(
      `INSERT INTO auth_rate_limits (identifier, identifier_type, action, attempt_count, last_attempt_at)
       VALUES ($1, 'email', 'login', 3, clock_timestamp())`,
      ['lock-wait@test']
    );
    const holder = await pool.connect();
    let waiterDone = false;
    try {
      await holder.query('BEGIN');
      const {
        rows: [holderPidRow],
      } = await holder.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
      const holderPid = holderPidRow.pid;
      await holder.query(
        `SELECT * FROM auth_rate_limits
         WHERE identifier = $1 AND identifier_type = $2 AND action = $3
         FOR UPDATE`,
        ['lock-wait@test', 'email', 'login']
      );
      const waiter = checkRateLimit('lock-wait@test', 'email', 'login').then((r: RateLimitOutcome) => {
        waiterDone = true;
        return r;
      });
      const waiterPid = await waitForPeerLockWait(holderPid);
      expect(waiterPid).toBeGreaterThan(0);
      expect(waiterDone).toBe(false);
      await holder.query('COMMIT');
      const result = await waiter;
      expect(result.allowed).toBe(true);
      expect(waiterDone).toBe(true);
    } finally {
      holder.release();
    }
  });

  it('RL-ATOMIC-13 — waiter observes state updated while waiting for lock', async () => {
    const checkRateLimit = loadCheckRateLimit();
    await pool.query(
      `INSERT INTO auth_rate_limits (identifier, identifier_type, action, attempt_count, last_attempt_at, blocked_until)
       VALUES ($1, 'email', 'login', 5, clock_timestamp(), clock_timestamp() + interval '1 hour')`,
      ['lock-refresh@test']
    );
    const holder = await pool.connect();
    try {
      await holder.query('BEGIN');
      const {
        rows: [holderPidRow],
      } = await holder.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
      const holderPid = holderPidRow.pid;
      await holder.query(
        `SELECT * FROM auth_rate_limits
         WHERE identifier = $1 AND identifier_type = $2 AND action = $3
         FOR UPDATE`,
        ['lock-refresh@test', 'email', 'login']
      );
      const waiter = checkRateLimit('lock-refresh@test', 'email', 'login');
      await waitForPeerLockWait(holderPid);
      await holder.query(
        `UPDATE auth_rate_limits
         SET blocked_until = NULL,
             attempt_count = 1,
             last_attempt_at = TIMESTAMPTZ '2000-01-01T00:00:00Z'
         WHERE identifier = $1`,
        ['lock-refresh@test']
      );
      await holder.query('COMMIT');
      const result = await waiter;
      expect(result.allowed).toBe(true);
    } finally {
      holder.release();
    }
  });

  /** Wrap app pool connects so rate-limit transactions run under a non-UTC PostgreSQL session TZ. */
  function spyAppPoolTimezone(timeZone: string) {
    jest.resetModules();
    const refresh = require('../../api/v1/auth/refresh-token.service');
    const realPool = refresh.getPool();
    const originalConnect = realPool.connect.bind(realPool);
    return jest.spyOn(realPool, 'connect').mockImplementation(async () => {
      const client = await originalConnect();
      await client.query(`SET TIME ZONE '${timeZone}'`);
      return client;
    });
  }

  it('RL-ATOMIC-15 — window/block decisions stable when app session TimeZone ≠ UTC', async () => {
    await pool.query(
      `INSERT INTO auth_rate_limits (identifier, identifier_type, action, attempt_count, last_attempt_at)
       VALUES ('tz-window@test', 'email', 'login', 5, TIMESTAMP '1999-01-01 00:00:00')`
    );
    await pool.query(
      `INSERT INTO auth_rate_limits (identifier, identifier_type, action, attempt_count, last_attempt_at, blocked_until)
       VALUES ('tz-unblock@test', 'email', 'login', 5, clock_timestamp(), TIMESTAMP '1999-01-01 00:00:00')`
    );

    const connectSpy = spyAppPoolTimezone('America/Sao_Paulo');
    try {
      const { checkRateLimit } = require('../../api/v1/auth/rate-limit.service');
      const windowReset = await checkRateLimit('tz-window@test', 'email', 'login');
      expect(windowReset.allowed).toBe(true);

      const afterBlock = await checkRateLimit('tz-unblock@test', 'email', 'login');
      expect(afterBlock.allowed).toBe(true);

      const fresh = await checkRateLimit('tz-fresh@test', 'email', 'login');
      expect(fresh.allowed).toBe(true);

      const {
        rows: [stored],
      } = await pool.query<{ ms: string }>(
        `SELECT EXTRACT(EPOCH FROM (last_attempt_at AT TIME ZONE 'UTC')) * 1000 AS ms
         FROM auth_rate_limits WHERE identifier = 'tz-fresh@test'`
      );
      const wallMs = Number(stored.ms);
      expect(Math.abs(wallMs - Date.now())).toBeLessThan(120_000);
    } finally {
      connectSpy.mockRestore();
      jest.resetModules();
    }
  });

  it('RL-ATOMIC-14 — COMMIT rejected before server ack → storeUnavailable (not lost-ack indeterminate)', async () => {
    jest.resetModules();
    try {
      const refresh = require('../../api/v1/auth/refresh-token.service');
      const realPool = refresh.getPool();
      const originalConnect = realPool.connect.bind(realPool);
      jest.spyOn(realPool, 'connect').mockImplementation(async () => {
        const client = await originalConnect();
        const originalQuery = client.query.bind(client);
        client.query = ((text: string, params?: unknown[]) => {
          if (text === 'COMMIT') {
            return Promise.reject(new Error('simulated COMMIT transport failure'));
          }
          return originalQuery(text, params);
        }) as typeof client.query;
        return client;
      });
      const { checkRateLimit } = require('../../api/v1/auth/rate-limit.service');
      const result = await checkRateLimit('commit-fail@test', 'email', 'login');
      expect(result.allowed).toBe(false);
      expect(result.storeUnavailable).toBe(true);
      // Mock rejects COMMIT before PostgreSQL processes it; ROLLBACK succeeds.
      // Does not simulate server commit with a lost client response (separate future harness).
    } finally {
      jest.restoreAllMocks();
    }
  });

  it('RL-ATOMIC-11 — MFA/session consumers respect same store', async () => {
    const checkRateLimit = loadCheckRateLimit();
    const {
      enforceTwoFactorSetupRateLimit,
      enforceSessionRateLimit,
    } = require('../../api/v1/auth/rate-limit.service');
    const setupResults = await concurrentGate<RateLimitOutcome>(12, () =>
      enforceTwoFactorSetupRateLimit(42)
    );
    expect(setupResults.filter((r) => r.allowed).length).toBe(LOGIN_MAX_PROD);
    await pool.query('DELETE FROM auth_rate_limits');
    const sessionResults = await concurrentGate<RateLimitOutcome>(150, () =>
      enforceSessionRateLimit('203.0.113.9')
    );
    const sessionMax = 120;
    expect(sessionResults.filter((r) => r.allowed).length).toBe(sessionMax);
    expect(checkRateLimit).toBeDefined();
  });
});