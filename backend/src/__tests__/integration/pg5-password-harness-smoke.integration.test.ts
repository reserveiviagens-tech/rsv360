/**
 * P06-F phase A — harness smoke (P04 v2 H1–H6). Disposable PostgreSQL only.
 * @jest-environment node
 */
import { execFileSync, spawnSync } from 'child_process';
import { randomBytes } from 'crypto';
import fs from 'fs';
import path from 'path';
import { Pool, type PoolClient } from 'pg';
import { spawnPg5Backend } from '../helpers/pg5-spawn-backend';

const container = `rsv360-pg5-harness-${randomBytes(4).toString('hex')}`;
const schemaSql = fs.readFileSync(
  path.resolve(__dirname, '../helpers/pg5-disposable-schema.sql'),
  'utf8',
);

const TRUNCATE_ALL = `TRUNCATE users, user_2fa, login_2fa_challenges, refresh_tokens,
  password_reset_tokens, auth_rate_limits, login_attempts RESTART IDENTITY`;

describe('PG5 password harness smoke (P06-F phase A)', () => {
  jest.setTimeout(180000);

  let pool: Pool;
  let started = false;
  let base = '';
  let backend: ReturnType<typeof spawnPg5Backend> | undefined;
  const testUserId = 9001;
  const testEmail = 'user-9001@example.test';

  async function control(action: string, data: Record<string, unknown> = {}) {
    const response = await fetch(`${base}/test/control`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action, ...data }),
    });
    const body = (await response.json()) as Record<string, unknown>;
    if (response.status !== 200) throw new Error(`control ${action}: ${body.error ?? response.status}`);
    return body;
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
    process.env.JWT_SECRET = 'synthetic-backend-session-secret-for-tests';
    process.env.JWT_REFRESH_SECRET = 'synthetic-backend-refresh-secret-for-tests';
    process.env.AUTH_MFA_ENFORCE = 'false';
    process.env.AUTH_STEP_UP_ENABLED = 'false';
    process.env.PG5_TEST_USER_ID = String(testUserId);
    process.env.PG5_TEST_EMAIL = testEmail;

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

    await pool.query(schemaSql);

    backend = spawnPg5Backend({ ...process.env });
    const backendPort = await backend.waitForPort();
    base = `http://127.0.0.1:${backendPort}`;
  });

  afterAll(async () => {
    backend?.kill();
    if (pool) await pool.end();
    if (started) spawnSync('docker', ['rm', '--force', container], { stdio: 'pipe' });
  });

  beforeEach(async () => {
    await pool.query(TRUNCATE_ALL);
    const bcrypt = require('bcryptjs');
    const hash = await bcrypt.hash('synthetic-password', 4);
    await pool.query(
      `INSERT INTO users (id, email, password_hash, role, is_active)
       VALUES ($1, $2, $3, 'admin', true)`,
      [testUserId, testEmail, hash],
    );
    await control('clear-rate-limits');
    await control('limits');
  });

  it('H1 — captures child stdout/stderr via pipe', async () => {
    await control('probe-log');
    await new Promise((r) => setTimeout(r, 200));
    expect(backend!.stdout).toContain('PG5_HARNESS_PROBE_STDOUT_MARKER');
    expect(backend!.stderr).toContain('PG5_HARNESS_PROBE_STDERR_MARKER');
    expect(backend!.stdout).not.toMatch(/synthetic-password|@example\.test/);
  });

  it('H3 — auth_rate_limits exists; change-password route not 503 from missing table', async () => {
    const reg = await pool.query(`SELECT to_regclass('public.auth_rate_limits') AS t`);
    expect(reg.rows[0]?.t).toBe('auth_rate_limits');
    const response = await fetch(`${base}/api/v1/auth/change-password`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.10' },
      body: JSON.stringify({
        email: testEmail,
        current_password: 'wrong',
        new_password: 'synthetic-new-password',
        new_password_confirmation: 'synthetic-new-password',
        totp_code: '000000',
      }),
    });
    expect(response.status).not.toBe(503);
  });

  it('H4 — truncate clears password_reset_tokens and auth_rate_limits', async () => {
    await pool.query(
      `INSERT INTO auth_rate_limits (identifier, identifier_type, action, attempt_count)
       VALUES ('203.0.113.1', 'ip', 'change-password', 1)`,
    );
    await pool.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES ($1, 'hash', now() + interval '1 hour')`,
      [testUserId],
    );
    await pool.query(TRUNCATE_ALL);
    const limits = await pool.query('SELECT count(*)::int AS c FROM auth_rate_limits');
    const tokens = await pool.query('SELECT count(*)::int AS c FROM password_reset_tokens');
    expect(limits.rows[0].c).toBe(0);
    expect(tokens.rows[0].c).toBe(0);
  });

  it('H6 — parameterized test user via PG5_TEST_EMAIL', async () => {
    const rows = await pool.query('SELECT email FROM users WHERE id = $1', [testUserId]);
    expect(rows.rows[0].email).toBe(testEmail);
    const login = await control('login', { email: testEmail });
    expect(login.requires_mfa_enrollment === true || login.requires_two_factor === true || login.access_token).toBeTruthy();
  });

  it('H2/T3 — advisory lock contention and release (deterministic)', async () => {
    const holder: PoolClient = await pool.connect();
    const waiter: PoolClient = await pool.connect();
    try {
      await holder.query('BEGIN');
      await holder.query(`SELECT pg_advisory_xact_lock(706, $1)`, [testUserId]);
      await waiter.query('BEGIN');
      await waiter.query(`SET LOCAL lock_timeout = '500ms'`);
      await expect(waiter.query(`SELECT pg_advisory_xact_lock(706, $1)`, [testUserId])).rejects.toMatchObject({
        code: '55P03',
      });
      await holder.query('COMMIT');
      await waiter.query('ROLLBACK');
      await waiter.query('BEGIN');
      await waiter.query(`SELECT pg_advisory_xact_lock(706, $1)`, [testUserId]);
      await waiter.query('COMMIT');
    } finally {
      holder.release();
      waiter.release();
    }
  });

  it('rollback — UPDATE reverted leaves prior password_hash', async () => {
    const before = await pool.query('SELECT password_hash FROM users WHERE id = $1', [testUserId]);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('UPDATE users SET password_hash = $1 WHERE id = $2', ['bogus', testUserId]);
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
    const after = await pool.query('SELECT password_hash FROM users WHERE id = $1', [testUserId]);
    expect(after.rows[0].password_hash).toBe(before.rows[0].password_hash);
  });

  it('H2 — versioned helper files exist in repo', () => {
    const root = path.resolve(__dirname, '../../..');
    expect(fs.existsSync(path.join(root, 'scripts/pg5/pg5-enroll-run.ps1'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'scripts/pg5/pg5-mfa-scope-snapshot.cjs'))).toBe(true);
    expect(fs.existsSync(path.join(__dirname, '../helpers/pg5-review-block-network.cjs'))).toBe(true);
    expect(fs.existsSync(path.join(__dirname, '../helpers/pg5-disposable-schema.sql'))).toBe(true);
  });
});