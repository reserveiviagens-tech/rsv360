/**
 * P06-F phase B — P04 failure scenarios via reference tx + detection (harness only).
 * @jest-environment node
 */
import { execFileSync, spawnSync } from 'child_process';
import { randomBytes } from 'crypto';
import fs from 'fs';
import path from 'path';
import { Pool, type PoolClient } from 'pg';
import { spawnPg5Backend } from '../helpers/pg5-spawn-backend';

const ref = require('../helpers/pg5-harness-reference-tx.cjs');
const { exactlyOneSuccess } = require('../helpers/pg5-harness-exactly-one.cjs');
const net = require('net');
const pg5OriginalNetConnect = net.Socket.prototype.connect;

const container = `rsv360-pg5-fail-${randomBytes(4).toString('hex')}`;
const schemaSql = [
  fs.readFileSync(path.resolve(__dirname, '../helpers/pg5-disposable-schema.sql'), 'utf8'),
  fs.readFileSync(path.resolve(__dirname, '../helpers/pg5-harness-fault-triggers.sql'), 'utf8'),
].join('\n');

const TRUNCATE_ALL = `TRUNCATE users, user_2fa, login_2fa_challenges, refresh_tokens,
  password_reset_tokens, auth_rate_limits, login_attempts, pg5_harness_audit RESTART IDENTITY`;

describe('PG5 password harness phase B (P04 failure matrix)', () => {
  jest.setTimeout(300000);

  let pool: Pool;
  let started = false;
  const testUserId = 9001;
  const testEmail = 'user-9001@example.test';
  let backend: ReturnType<typeof spawnPg5Backend> | undefined;
  let backendBase = '';

  async function seedUser(hash = 'hash-old') {
    await pool.query(
      `INSERT INTO users (id, email, password_hash, role, is_active)
       VALUES ($1, $2, $3, 'admin', true)`,
      [testUserId, testEmail, hash],
    );
  }

  async function seedResetToken(userId = testUserId) {
    const r = await pool.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES ($1, 'th', now() + interval '1 hour') RETURNING id`,
      [userId],
    );
    return r.rows[0].id as number;
  }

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
        'POSTGRES_DB=mfa_test',
        '-p',
        '127.0.0.1::5432',
        'postgres:16-alpine',
      ],
      { stdio: 'pipe' },
    );
    started = true;
    const mapping = execFileSync('docker', ['port', container, '5432/tcp'], { encoding: 'utf8' }).trim();
    const port = Number(mapping.split('\n')[0].trim().split(':').pop());
    if (!port || [5432, 5433].includes(port)) throw new Error('Unexpected test database port');
    process.env.DATABASE_URL = `postgresql://postgres@127.0.0.1:${port}/mfa_test`;
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    for (let i = 0; i < 100; i++) {
      try {
        await pool.query('SELECT 1');
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 300));
      }
    }
    await pool.query(schemaSql);
    process.env.JWT_SECRET = 'synthetic-backend-session-secret-for-tests';
    backend = spawnPg5Backend({ ...process.env, PG5_TEST_USER_ID: String(testUserId), PG5_TEST_EMAIL: testEmail });
    const backendPort = await backend.waitForPort();
    backendBase = `http://127.0.0.1:${backendPort}`;
  });

  afterAll(async () => {
    net.Socket.prototype.connect = pg5OriginalNetConnect;
    backend?.kill();
    await pool?.end();
    if (started) spawnSync('docker', ['rm', '--force', container], { stdio: 'pipe' });
  });

  beforeEach(async () => {
    await pool.query(TRUNCATE_ALL);
    await pool.query(`SELECT pg5_harness_reset_counters()`);
    await seedUser();
  });

  async function assertV1V7(userId: number, hashBefore: string) {
    const u = await pool.query(`SELECT password_hash, password_changed_at FROM users WHERE id = $1`, [userId]);
    expect(u.rows[0]?.password_hash).toBe(hashBefore);
    const activeCh = await pool.query(
      `SELECT count(*)::int c FROM login_2fa_challenges WHERE user_id = $1 AND consumed_at IS NULL`,
      [userId],
    );
    return activeCh.rows[0].c;
  }

  describe('B-R4 — exactly-one success criterion (P04 #13)', () => {
    it('meta-test: rejects 0 and 2+, accepts exactly 1', () => {
      expect(exactlyOneSuccess([])).toBe(false);
      expect(exactlyOneSuccess([{ ok: false }, { ok: false }])).toBe(false);
      expect(exactlyOneSuccess([{ ok: true }])).toBe(true);
      expect(exactlyOneSuccess([{ ok: true }, { ok: false }])).toBe(true);
      expect(exactlyOneSuccess([{ ok: true }, { ok: true }])).toBe(false);
    });
  });

  describe('P04 redefinição', () => {
    it('#13 reference concurrent reset satisfies exactly-one; permissive pair violates', async () => {
      const tokenId = await seedResetToken();
      const newHash = 'hash-new';
      const run = (mode: 'reference' | 'legacy_no_token_null') =>
        ref.resetPasswordReference(pool, { tokenRowId: tokenId, userId: testUserId, newHash, mode });

      const results = await Promise.all([run('reference'), run('reference')]);
      expect(exactlyOneSuccess(results)).toBe(true);
      expect(results.some((r) => r.status === 401)).toBe(true);

      expect(exactlyOneSuccess([{ ok: true }, { ok: true }])).toBe(false);
    });

    it('#14 fault on token consume — 503 and V1 (reference)', async () => {
      const tokenId = await seedResetToken();
      const res = await ref.resetPasswordReference(pool, {
        tokenRowId: tokenId,
        userId: testUserId,
        newHash: 'hash-new',
        faultLocals: { beforeTokenConsume: { 'pg5.harness.fail_token_consume': '1' } },
      });
      expect(res.ok).toBe(false);
      expect(res.status).toBe(503);
      expect(res.hashUnchanged).toBe(true);
      const tok = await pool.query(`SELECT used_at FROM password_reset_tokens WHERE id = $1`, [tokenId]);
      expect(tok.rows[0].used_at).toBeNull();
    });

    it('#16c — second token invalidated after success', async () => {
      const t1 = await seedResetToken();
      const t2 = (
        await pool.query(
          `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
           VALUES ($1, 'th2', now() + interval '1 hour') RETURNING id`,
          [testUserId],
        )
      ).rows[0].id;
      const res = await ref.resetPasswordReference(pool, {
        tokenRowId: t1,
        userId: testUserId,
        newHash: 'hash-new',
      });
      expect(res.ok).toBe(true);
      const row2 = await pool.query(`SELECT used_at FROM password_reset_tokens WHERE id = $1`, [t2]);
      expect(row2.rows[0].used_at).not.toBeNull();
    });

    it('#7/#16 — fault on audit insert rolls back (reference)', async () => {
      const tokenId = await seedResetToken();
      const res = await ref.resetPasswordReference(pool, {
        tokenRowId: tokenId,
        userId: testUserId,
        newHash: 'hash-new',
        faultLocals: { beforeAudit: { 'pg5.harness.fail_audit': '1' } },
      });
      expect(res.ok).toBe(false);
      expect(res.status).toBe(503);
      expect(res.hashUnchanged).toBe(true);
      const aud = await pool.query(`SELECT count(*)::int c FROM pg5_harness_audit`);
      expect(aud.rows[0].c).toBe(0);
    });

    it('#8 reset path — fault on password update rolls back (reference)', async () => {
      const tokenId = await seedResetToken();
      const res = await ref.resetPasswordReference(pool, {
        tokenRowId: tokenId,
        userId: testUserId,
        newHash: 'hash-new',
        faultLocals: { beforePassword: { 'pg5.harness.fail_users_pw': '1' } },
      });
      expect(res.status).toBe(503);
      expect(res.hashUnchanged).toBe(true);
    });
  });

  describe('P04 troca autenticada (reference)', () => {
    it('#6 P04 — fault on 2nd UPDATE login_2fa_challenges row (fail_challenges_nth=2)', async () => {
      await pool.query(`SELECT pg5_harness_reset_counters()`);
      await pool.query(
        `INSERT INTO login_2fa_challenges (temp_token_hash, user_id, expires_at)
         VALUES ('only', $1, now() + interval '5 min')`,
        [testUserId],
      );
      const controlOneRow = await ref.changePasswordReference(pool, {
        userId: testUserId,
        email: testEmail,
        verifiedHash: 'hash-old',
        newHash: 'hash-new-ok',
        faultLocals: { beforeChallenges: { 'pg5.harness.fail_challenges_nth': '2' } },
      });
      expect(controlOneRow.ok).toBe(true);

      await pool.query(TRUNCATE_ALL);
      await pool.query(`SELECT pg5_harness_reset_counters()`);
      await seedUser();
      await pool.query(
        `INSERT INTO login_2fa_challenges (temp_token_hash, user_id, expires_at)
         VALUES ('a', $1, now() + interval '5 min'),
                ('b', $1, now() + interval '5 min')`,
        [testUserId],
      );
      const beforeCtr = await pool.query(
        `SELECT hit FROM pg5_harness_stmt_counters WHERE name = 'challenges'`,
      );
      expect(beforeCtr.rows[0].hit).toBe(0);
      const res = await ref.changePasswordReference(pool, {
        userId: testUserId,
        email: testEmail,
        verifiedHash: 'hash-old',
        newHash: 'hash-new',
        faultLocals: { beforeChallenges: { 'pg5.harness.fail_challenges_nth': '2' } },
      });
      expect(res.ok).toBe(false);
      expect(res.status).toBe(503);
      expect(res.hashUnchanged).toBe(true);
      const afterCtr = await pool.query(
        `SELECT hit FROM pg5_harness_stmt_counters WHERE name = 'challenges'`,
      );
      expect(afterCtr.rows[0].hit).toBe(0);
    });

    it('#5 reference revokes pending challenges (S3 partial)', async () => {
      await pool.query(
        `INSERT INTO login_2fa_challenges (temp_token_hash, user_id, expires_at)
         VALUES ('c', $1, now() + interval '5 min')`,
        [testUserId],
      );
      const res = await ref.changePasswordReference(pool, {
        userId: testUserId,
        email: testEmail,
        verifiedHash: 'hash-old',
        newHash: 'hash-new',
      });
      expect(res.ok).toBe(true);
      const left = await pool.query(
        `SELECT count(*)::int c FROM login_2fa_challenges WHERE user_id = $1 AND consumed_at IS NULL`,
        [testUserId],
      );
      expect(left.rows[0].c).toBe(0);
    });
  });

  describe('P04 v2 #26–28 (reference primitives)', () => {
    it('#26 R2 — legacy rotate allows double insert pattern', async () => {
      const ins = await pool.query(
        `INSERT INTO refresh_tokens (user_id, token_hash, revoked_at) VALUES ($1, 'r1', NULL) RETURNING id`,
        [testUserId],
      );
      const id = ins.rows[0].id;
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const leg = await ref.rotateRefreshLegacy(client, id, testUserId);
        expect(leg.ok).toBe(true);
        const cnt = await client.query(
          `SELECT count(*)::int c FROM refresh_tokens WHERE user_id = $1`,
          [testUserId],
        );
        expect(cnt.rows[0].c).toBeGreaterThan(1);
        await client.query('ROLLBACK');
      } finally {
        client.release();
      }
    });

    it('#27 R3 — challenge consumed twice only once (reference)', async () => {
      const ins = await pool.query(
        `INSERT INTO login_2fa_challenges (temp_token_hash, user_id, expires_at)
         VALUES ('x', $1, now() + interval '5 min') RETURNING id`,
        [testUserId],
      );
      const id = ins.rows[0].id;
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        expect((await ref.consumeChallengeReference(client, id)).ok).toBe(true);
        expect((await ref.consumeChallengeReference(client, id)).ok).toBe(false);
        await client.query('ROLLBACK');
      } finally {
        client.release();
      }
    });

    it('#28 fault on refresh revoke — rollback hash (change reference)', async () => {
      await pool.query(
        `INSERT INTO refresh_tokens (user_id, token_hash) VALUES ($1, 'rt')`,
        [testUserId],
      );
      const res = await ref.changePasswordReference(pool, {
        userId: testUserId,
        email: testEmail,
        verifiedHash: 'hash-old',
        newHash: 'hash-new',
        faultLocals: { beforeRefresh: { 'pg5.harness.fail_refresh_revoke': '1' } },
      });
      expect(res.ok).toBe(false);
      expect(res.hashUnchanged).toBe(true);
    });
  });

  describe('P04 concorrência / locks', () => {
    it('#21 lock_timeout — 503 under held advisory (reference)', async () => {
      const holder: PoolClient = await pool.connect();
      try {
        await holder.query('BEGIN');
        await holder.query(`SELECT pg_advisory_xact_lock(706, $1)`, [testUserId]);
        const tokenId = await seedResetToken();
        const res = await ref.resetPasswordReference(pool, {
          tokenRowId: tokenId,
          userId: testUserId,
          newHash: 'hash-new',
        });
        expect(res.ok).toBe(false);
        expect(['lock_timeout', 'db_unavailable']).toContain(res.detail);
        await holder.query('COMMIT');
      } finally {
        holder.release();
      }
    });

    it('#16c detection — legacy_no_tx leaves partial state', async () => {
      const tokenId = await seedResetToken();
      const res = await ref.resetPasswordReference(pool, {
        tokenRowId: tokenId,
        userId: testUserId,
        newHash: 'hash-new',
        mode: 'legacy_no_tx',
      });
      expect(res.ok).toBe(true);
      const u = await pool.query(`SELECT password_hash FROM users WHERE id = $1`, [testUserId]);
      expect(u.rows[0].password_hash).toBe('hash-new');
      const tok = await pool.query(`SELECT used_at FROM password_reset_tokens WHERE id = $1`, [tokenId]);
      expect(tok.rows[0].used_at).not.toBeNull();
      const ch = await pool.query(
        `INSERT INTO login_2fa_challenges (temp_token_hash, user_id, expires_at)
         VALUES ('z', $1, now() + interval '5 min') RETURNING id`,
        [testUserId],
      );
      expect(ch.rowCount).toBe(1);
    });
  });

  describe('P04 #22 / H1 — stdout capture', () => {
    it('child pipe excludes secrets after probe', async () => {
      const response = await fetch(`${backendBase}/test/control`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'probe-log' }),
      });
      expect(response.status).toBe(200);
      await new Promise((r) => setTimeout(r, 150));
      expect(backend!.stdout).toContain('PG5_HARNESS_PROBE_STDOUT_MARKER');
      expect(backend!.stdout).not.toMatch(/hash-new|synthetic-reset/);
    });
  });

  describe('H2 network block documentation', () => {

    it('records PG5_NET_BLOCKED for disallowed host when preload active', () => {
      jest.isolateModules(() => {
        const block = require('../helpers/pg5-review-block-network.cjs');
        expect(block.PG5_NET_BLOCK_ACTIVE).toBe(true);
        expect(() => {
          const s = new net.Socket();
          s.connect({ port: 443, host: '203.0.113.1' });
        }).toThrow(/PG5 test network blocked/);
      });
      net.Socket.prototype.connect = pg5OriginalNetConnect;
    });

    it('documents connect-by-port-only (no host) is allowed by current preload (P2)', () => {
      jest.isolateModules(() => {
        require('../helpers/pg5-review-block-network.cjs');
        const s = new net.Socket();
        let blocked = false;
        s.on('error', () => {
          /* ECONNREFUSED expected; not PG5_NET_BLOCKED */
        });
        try {
          s.connect(9999);
        } catch (e) {
          if (String(e).includes('PG5 test network blocked')) blocked = true;
        }
        expect(blocked).toBe(false);
        s.destroy();
      });
      net.Socket.prototype.connect = pg5OriginalNetConnect;
    });
  });

});