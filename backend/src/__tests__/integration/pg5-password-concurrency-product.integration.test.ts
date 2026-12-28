/**
 * MF-A / CA-A03–A04 — product password concurrency on disposable PostgreSQL.
 * @jest-environment node
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import { teardownPg5DisposableIntegration } from '../helpers/pg5-pg-disposable-teardown';

const backendRoot = path.resolve(__dirname, '../../..');
const schemaSql = fs.readFileSync(
  path.join(backendRoot, 'src/__tests__/helpers/pg5-disposable-schema.sql'),
  'utf8',
);
const faultSql = fs.readFileSync(
  path.join(backendRoot, 'src/__tests__/helpers/pg5-harness-fault-triggers.sql'),
  'utf8',
);

function exactlyOneSuccess(results: Array<{ message?: string; status?: number; error?: string }>) {
  const ok = results.filter((r) => r.message && !r.error).length;
  return ok === 1;
}

describe('P06-A MF-A product concurrency', () => {
  jest.setTimeout(180000);

  let pool: Pool;
  let container = '';
  let started = false;
  const testUserId = 9101;
  const testEmail = 'concurrent@test.example';

  beforeAll(async () => {
    container = `pg5-p06a-conc-${Date.now()}`;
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
    pool.on('error', () => {});
    let ready = false;
    for (let i = 0; i < 100 && !ready; i++) {
      try {
        await pool.query('SELECT 1');
        ready = true;
      } catch {
        await new Promise((r) => setTimeout(r, 200));
      }
    }
    await pool.query(schemaSql);
    await pool.query(faultSql);
    const bcrypt = require('bcryptjs');
    const hash = await bcrypt.hash('ConcurrentPass1!', 4);
    await pool.query(
      `INSERT INTO users (id, email, password_hash, role, is_active, status, auth_epoch)
       VALUES ($1, $2, $3, 'admin', true, 'active', 0)`,
      [testUserId, testEmail, hash],
    );
  });

  afterAll(async () => {
    await teardownPg5DisposableIntegration({ pool, container, started });
  });

  async function seedResetToken() {
    const crypto = require('crypto');
    const raw = crypto.randomBytes(16).toString('base64url');
    const tokenHash = crypto.createHash('sha256').update(raw).digest('hex');
    const ins = await pool.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, now() + interval '1 hour') RETURNING id`,
      [testUserId, tokenHash],
    );
    return { raw, tokenId: ins.rows[0].id as number };
  }

  async function setUserPasswordPlain(plain: string) {
    const bcrypt = require('bcryptjs');
    const hash = await bcrypt.hash(plain, 4);
    await pool.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [hash, testUserId]);
    return plain;
  }

  it('MF-A01 — two concurrent resets on same token: exactly one success', async () => {
    jest.resetModules();
    const { raw, tokenId } = await seedResetToken();
    const epochBefore = (await pool.query(`SELECT auth_epoch FROM users WHERE id = $1`, [testUserId]))
      .rows[0].auth_epoch;
    const { resetPasswordWithToken } = require('../../api/v1/auth/password-reset.service');
  const payload = {
      token: raw,
      password: 'ResetWinPass2!',
      password_confirmation: 'ResetWinPass2!',
    };
    const results = await Promise.all([
      resetPasswordWithToken(payload),
      resetPasswordWithToken(payload),
    ]);
    expect(exactlyOneSuccess(results)).toBe(true);
    expect(results.some((r) => r.status === 401)).toBe(true);
    const used = await pool.query(`SELECT used_at FROM password_reset_tokens WHERE id = $1`, [tokenId]);
    expect(used.rows[0].used_at).not.toBeNull();
    const epochAfter = (await pool.query(`SELECT auth_epoch FROM users WHERE id = $1`, [testUserId])).rows[0]
      .auth_epoch;
    expect(epochAfter - epochBefore).toBe(1);
    const auditOk = await pool.query(
      `SELECT count(*)::int c FROM password_audit WHERE user_id = $1 AND event = 'PasswordResetSucceeded'`,
      [testUserId],
    );
    expect(auditOk.rows[0].c).toBe(1);
  });

  it('MF-A02 — two concurrent changes: exactly one success, epoch +1', async () => {
    jest.resetModules();
    jest.doMock('../../api/v1/auth/two-factor.service', () => ({
      verifyEnabledTotp: async () => ({ ok: true }),
    }));
    const epochBefore = (await pool.query(`SELECT auth_epoch FROM users WHERE id = $1`, [testUserId])).rows[0]
      .auth_epoch;
    const { changePasswordWithTotp } = require('../../api/v1/auth/change-password.service');
    const base = {
      email: testEmail,
      current_password: 'ResetWinPass2!',
      totp_code: '123456',
      expected_user_id: testUserId,
    };
    const results = await Promise.all([
      changePasswordWithTotp({ ...base, new_password: 'ChangeA9!', password_confirmation: 'ChangeA9!' }),
      changePasswordWithTotp({ ...base, new_password: 'ChangeB9!', password_confirmation: 'ChangeB9!' }),
    ]);
    expect(exactlyOneSuccess(results)).toBe(true);
    const epochAfter = (await pool.query(`SELECT auth_epoch FROM users WHERE id = $1`, [testUserId])).rows[0]
      .auth_epoch;
    expect(epochAfter - epochBefore).toBe(1);
  });

  it('MF-A03 — concurrent reset and change (same user): exactly one mutation, epoch +1 (CA-A03)', async () => {
    jest.resetModules();
    jest.doMock('../../api/v1/auth/two-factor.service', () => ({
      verifyEnabledTotp: async () => ({ ok: true }),
    }));
    const currentPlain = await setUserPasswordPlain('A03CurrentPass1!');
    const resetPlain = 'MixedReset3!';
    const changePlain = 'MixedChange4!';
    const { raw, tokenId } = await seedResetToken();
    const epochBefore = (await pool.query(`SELECT auth_epoch FROM users WHERE id = $1`, [testUserId])).rows[0]
      .auth_epoch;
    const auditBefore = (
      await pool.query(
        `SELECT count(*)::int c FROM password_audit
         WHERE user_id = $1 AND event IN ('PasswordResetSucceeded', 'PasswordChanged')`,
        [testUserId],
      )
    ).rows[0].c;
    const { resetPasswordWithToken } = require('../../api/v1/auth/password-reset.service');
    const { changePasswordWithTotp } = require('../../api/v1/auth/change-password.service');
    const results = await Promise.all([
      resetPasswordWithToken({
        token: raw,
        password: resetPlain,
        password_confirmation: resetPlain,
      }),
      changePasswordWithTotp({
        email: testEmail,
        current_password: currentPlain,
        new_password: changePlain,
        password_confirmation: changePlain,
        totp_code: '123456',
        expected_user_id: testUserId,
      }),
    ]);
    expect(exactlyOneSuccess(results)).toBe(true);
    const epochAfter = (await pool.query(`SELECT auth_epoch FROM users WHERE id = $1`, [testUserId])).rows[0]
      .auth_epoch;
    expect(epochAfter - epochBefore).toBe(1);
    const bcrypt = require('bcryptjs');
    const storedHash = (
      await pool.query(`SELECT password_hash FROM users WHERE id = $1`, [testUserId])
    ).rows[0].password_hash as string;
    const resetWon = await bcrypt.compare(resetPlain, storedHash);
    const changeWon = await bcrypt.compare(changePlain, storedHash);
    expect(resetWon !== changeWon).toBe(true);
    expect(resetWon || changeWon).toBe(true);
    const auditAfter = (
      await pool.query(
        `SELECT count(*)::int c FROM password_audit
         WHERE user_id = $1 AND event IN ('PasswordResetSucceeded', 'PasswordChanged')`,
        [testUserId],
      )
    ).rows[0].c;
    expect(auditAfter - auditBefore).toBe(1);
    const tokenRow = await pool.query(`SELECT used_at FROM password_reset_tokens WHERE id = $1`, [tokenId]);
    if (resetWon) {
      expect(tokenRow.rows[0].used_at).not.toBeNull();
    } else {
      expect(tokenRow.rows[0].used_at).toBeNull();
    }
  });

  it('MF-A04 — concurrent resets for different users do not block each other', async () => {
    jest.resetModules();
    const otherId = 9102;
    const bcrypt = require('bcryptjs');
    const hash = await bcrypt.hash('OtherUser1!', 4);
    await pool.query(
      `INSERT INTO users (id, email, password_hash, role, is_active, status, auth_epoch)
       VALUES ($1, $2, $3, 'admin', true, 'active', 0)
       ON CONFLICT (id) DO UPDATE SET password_hash = EXCLUDED.password_hash`,
      [otherId, 'other-concurrent@test.example', hash],
    );
    const crypto = require('crypto');
    const mk = async (userId: number) => {
      const raw = crypto.randomBytes(12).toString('base64url');
      const h = crypto.createHash('sha256').update(raw).digest('hex');
      await pool.query(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
         VALUES ($1, $2, now() + interval '1 hour')`,
        [userId, h],
      );
      return { raw, password: `OtherPass-${userId}!` };
    };
    const a = await mk(testUserId);
    const b = await mk(otherId);
    const { resetPasswordWithToken } = require('../../api/v1/auth/password-reset.service');
    const results = await Promise.all([
      resetPasswordWithToken({
        token: a.raw,
        password: a.password,
        password_confirmation: a.password,
      }),
      resetPasswordWithToken({
        token: b.raw,
        password: b.password,
        password_confirmation: b.password,
      }),
    ]);
    expect(results.every((r) => r.message && !r.error)).toBe(true);
  });

  it('MF-A06 — advisory lock serializes second waiter (deterministic)', async () => {
    const holder = await pool.connect();
    const waiter = await pool.connect();
    try {
      await holder.query('BEGIN');
      await holder.query(`SELECT pg_advisory_xact_lock(706, $1)`, [testUserId]);
      await waiter.query('BEGIN');
      await waiter.query(`SET LOCAL lock_timeout = '800ms'`);
      await expect(waiter.query(`SELECT pg_advisory_xact_lock(706, $1)`, [testUserId])).rejects.toMatchObject({
        code: '55P03',
      });
      await holder.query('COMMIT');
      await waiter.query('ROLLBACK');
    } finally {
      holder.release();
      waiter.release();
    }
  });
});