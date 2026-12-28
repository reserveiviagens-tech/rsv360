/**
 * P06-A — product password services against disposable PostgreSQL.
 * @jest-environment node
 */
import { execFileSync } from 'child_process';
import { teardownPg5DisposableIntegration } from '../helpers/pg5-pg-disposable-teardown';
import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';

const backendRoot = path.resolve(__dirname, '../../..');
const schemaSql = fs.readFileSync(
  path.join(backendRoot, 'src/__tests__/helpers/pg5-disposable-schema.sql'),
  'utf8',
);
const faultSql = fs.readFileSync(
  path.join(backendRoot, 'src/__tests__/helpers/pg5-harness-fault-triggers.sql'),
  'utf8',
);

describe('P06-A product password transaction', () => {
  let pool: Pool;
  let container: string;
  let started = false;
  const testUserId = 9001;

  beforeAll(async () => {
    container = `pg5-p06a-${Date.now()}`;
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
    const mapping = execFileSync('docker', ['port', container, '5432/tcp'], {
      encoding: 'utf8',
    }).trim();
    const port = Number(mapping.split('\n')[0].trim().split(':').pop());
    if (!port || [5432, 5433].includes(port)) throw new Error('Unexpected test database port');
    process.env.DATABASE_URL = `postgresql://postgres@127.0.0.1:${port}/mfa_test`;
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    pool.on('error', () => {
      /* ignore idle client errors during container teardown */
    });
    let ready = false;
    for (let i = 0; i < 100 && !ready; i++) {
      try {
        await pool.query('SELECT 1');
        ready = true;
      } catch {
        await new Promise((r) => setTimeout(r, 200));
      }
    }
    if (!ready) throw new Error('PostgreSQL container not ready');
    await pool.query(schemaSql);
    await pool.query(faultSql);
    const bcrypt = require('bcryptjs');
    const hash = await bcrypt.hash('OldPassword1!', 4);
    await pool.query(
      `INSERT INTO users (id, email, password_hash, role, is_active, status, auth_epoch)
       VALUES ($1, $2, $3, 'admin', true, 'active', 0)`,
      [testUserId, 'p06a@test.example', hash],
    );
  }, 120000);

  afterAll(async () => {
    await teardownPg5DisposableIntegration({ pool, container, started });
  });

  it('changePasswordWithTotp updates hash, epoch, and revokes pending enrollment (PD-A3)', async () => {
    jest.resetModules();
    jest.doMock('../../api/v1/auth/two-factor.service', () => ({
      verifyEnabledTotp: async () => ({ ok: true }),
    }));
    await pool.query(
      `INSERT INTO login_2fa_challenges (temp_token_hash, user_id, expires_at)
       VALUES ('mfa-enrollment:deadbeef', $1, now() + interval '1 hour')`,
      [testUserId],
    );
    await pool.query(
      `INSERT INTO user_2fa (user_id, totp_secret_encrypted, enabled_at)
       VALUES ($1, 'enc-pending', NULL)
       ON CONFLICT (user_id) DO UPDATE SET enabled_at = NULL`,
      [testUserId],
    );
    const enabledAt = new Date().toISOString();
    const otherUserId = 9002;
    const bcrypt = require('bcryptjs');
    const otherHash = await bcrypt.hash('OtherPass1!', 4);
    await pool.query(
      `INSERT INTO users (id, email, password_hash, role, is_active, status, auth_epoch)
       VALUES ($1, $2, $3, 'admin', true, 'active', 0)`,
      [otherUserId, 'enabled-mfa@test.example', otherHash],
    );
    await pool.query(
      `INSERT INTO user_2fa (user_id, totp_secret_encrypted, enabled_at)
       VALUES ($1, 'enc-active', $2)`,
      [otherUserId, enabledAt],
    );

    const beforeEpoch = (
      await pool.query(`SELECT auth_epoch FROM users WHERE id = $1`, [testUserId])
    ).rows[0].auth_epoch;
    const { changePasswordWithTotp } = require('../../api/v1/auth/change-password.service');
    const result = await changePasswordWithTotp(
      {
        email: 'p06a@test.example',
        current_password: 'OldPassword1!',
        new_password: 'NewChangePass3!',
        password_confirmation: 'NewChangePass3!',
        totp_code: '123456',
        expected_user_id: testUserId,
      },
      { ipAddress: '203.0.113.11', surface: 'integration-test-change' },
    );
    expect(result.message).toBeTruthy();
    const afterUser = await pool.query(
      `SELECT auth_epoch FROM users WHERE id = $1`,
      [testUserId],
    );
    expect(afterUser.rows[0].auth_epoch).toBe(beforeEpoch + 1);
    const pending = await pool.query(`SELECT 1 FROM user_2fa WHERE user_id = $1`, [testUserId]);
    expect(pending.rows.length).toBe(0);
    const challenge = await pool.query(
      `SELECT consumed_at FROM login_2fa_challenges WHERE temp_token_hash = 'mfa-enrollment:deadbeef'`,
    );
    expect(challenge.rows[0].consumed_at).not.toBeNull();
    const stillEnabled = await pool.query(
      `SELECT enabled_at FROM user_2fa WHERE user_id = $1`,
      [otherUserId],
    );
    expect(stillEnabled.rows[0].enabled_at).not.toBeNull();
    const verifyNew = await bcrypt.compare(
      'NewChangePass3!',
      (
        await pool.query(`SELECT password_hash FROM users WHERE id = $1`, [testUserId])
      ).rows[0].password_hash,
    );
    expect(verifyNew).toBe(true);
    const verifyOld = await bcrypt.compare(
      'OldPassword1!',
      (
        await pool.query(`SELECT password_hash FROM users WHERE id = $1`, [testUserId])
      ).rows[0].password_hash,
    );
    expect(verifyOld).toBe(false);
  }, 60000);

  it('resetPasswordWithToken increments auth_epoch and consumes token once', async () => {
    jest.resetModules();
    const { hashToken, generateResetToken } = (() => {
      const crypto = require('crypto');
      return {
        hashToken: (t: string) => crypto.createHash('sha256').update(t).digest('hex'),
        generateResetToken: () => crypto.randomBytes(16).toString('base64url'),
      };
    })();
    const raw = generateResetToken();
    const ins = await pool.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, now() + interval '1 hour') RETURNING id`,
      [testUserId, hashToken(raw)],
    );
    const before = await pool.query(`SELECT auth_epoch FROM users WHERE id = $1`, [testUserId]);
    const { resetPasswordWithToken } = require('../../api/v1/auth/password-reset.service');
    const ok = await resetPasswordWithToken(
      {
        token: raw,
        password: 'NewPassword2!',
        password_confirmation: 'NewPassword2!',
      },
      { ipAddress: '203.0.113.10', surface: 'integration-test-reset' },
    );
    expect(ok.message).toBeTruthy();
    const after = await pool.query(`SELECT auth_epoch FROM users WHERE id = $1`, [testUserId]);
    expect(after.rows[0].auth_epoch).toBe(before.rows[0].auth_epoch + 1);
    const used = await pool.query(`SELECT used_at FROM password_reset_tokens WHERE id = $1`, [
      ins.rows[0].id,
    ]);
    expect(used.rows[0].used_at).not.toBeNull();
    const second = await resetPasswordWithToken({
      token: raw,
      password: 'NewPassword3!',
      password_confirmation: 'NewPassword3!',
    });
    expect(second.status).toBe(401);
    const audit = await pool.query(
      `SELECT event FROM password_audit WHERE user_id = $1 ORDER BY id DESC LIMIT 1`,
      [testUserId],
    );
    expect(audit.rows[0].event).toBe('PasswordResetSucceeded');
    const auditMeta = await pool.query(
      `SELECT ip_address, surface FROM password_audit WHERE user_id = $1 ORDER BY id DESC LIMIT 1`,
      [testUserId],
    );
    expect(auditMeta.rows[0].ip_address).toBe('203.0.113.10');
    expect(auditMeta.rows[0].surface).toBe('integration-test-reset');
  }, 60000);

  it('audit insert failure rolls back password reset (fail-closed)', async () => {
    jest.resetModules();
    await pool.query(`ALTER DATABASE mfa_test SET pg5.harness.fail_password_audit TO '1'`);
    try {
      const crypto = require('crypto');
      const raw = crypto.randomBytes(16).toString('base64url');
      const tokenHash = crypto.createHash('sha256').update(raw).digest('hex');
      await pool.query(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
         VALUES ($1, $2, now() + interval '1 hour')`,
        [testUserId, tokenHash],
      );
      const epochBefore = (
        await pool.query(`SELECT auth_epoch FROM users WHERE id = $1`, [testUserId])
      ).rows[0].auth_epoch;
      const { resetPasswordWithToken } = require('../../api/v1/auth/password-reset.service');
      const res = await resetPasswordWithToken({
        token: raw,
        password: 'RollbackPass5!',
        password_confirmation: 'RollbackPass5!',
      });
      expect(res.status).toBe(503);
      const epochAfter = (
        await pool.query(`SELECT auth_epoch FROM users WHERE id = $1`, [testUserId])
      ).rows[0].auth_epoch;
      expect(epochAfter).toBe(epochBefore);
      const tokenRow = await pool.query(
        `SELECT used_at FROM password_reset_tokens WHERE token_hash = $1`,
        [tokenHash],
      );
      expect(tokenRow.rows[0].used_at).toBeNull();
    } finally {
      await pool.query(`ALTER DATABASE mfa_test RESET pg5.harness.fail_password_audit`);
    }
  }, 60000);
});