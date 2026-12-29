/**
 * @jest-environment node
 */
import { execFileSync, fork, spawnSync, type ChildProcess } from 'child_process';
import { randomBytes } from 'crypto';
import path from 'path';
import { Pool } from 'pg';

type Result = { status: number; body: Record<string, any> };
const container = `rsv360-mfa-test-${randomBytes(4).toString('hex')}`;

describe('backend MFA enrollment restrictions', () => {
  jest.setTimeout(120000);
  const originalEnv = { ...process.env };
  let pool: Pool;
  let started = false;
  let child: ChildProcess | undefined;
  let base = '';
  let totpSecret = '';

  async function send(method: string, route: string, token?: string, body?: unknown, extra: Record<string, string> = {}): Promise<Result> {
    const headers: Record<string, string> = { 'content-type': 'application/json', ...extra };
    if (token) headers.authorization = `Bearer ${token}`;
    const response = await fetch(`${base}${route}`, {
      method,
      headers,
      ...(method === 'POST' ? { body: JSON.stringify(body ?? {}) } : {}),
    });
    return { status: response.status, body: (await response.json()) as Record<string, any> };
  }

  async function control(action: string, data: Record<string, unknown> = {}) {
    const response = await send('POST', '/test/control', undefined, { action, ...data });
    if (response.status !== 200) throw new Error(`Test control failed: ${action} ${response.body.error ?? ''}`);
    return response.body;
  }

  beforeAll(async () => {
    execFileSync('docker', [
      'run', '--detach', '--rm', '--name', container,
      '-e', 'POSTGRES_HOST_AUTH_METHOD=trust',
      '-e', 'POSTGRES_DB=mfa_test',
      '-p', '127.0.0.1::5432',
      'postgres:16-alpine',
    ], { stdio: 'pipe' });
    started = true;
    const mapping = execFileSync('docker', ['port', container, '5432/tcp'], { encoding: 'utf8' }).trim();
    const port = Number(mapping.split('\n')[0].trim().split(':').pop());
    if (!port || [5432, 5433].includes(port)) throw new Error('Unexpected test database port');

    process.env.DATABASE_URL = `postgresql://postgres@127.0.0.1:${port}/mfa_test`;
    process.env.JWT_SECRET = 'synthetic-backend-session-secret-for-tests';
    process.env.JWT_REFRESH_SECRET = 'synthetic-backend-refresh-secret-for-tests';
    process.env.AUTH_MFA_ENFORCE = 'true';
    process.env.AUTH_MFA_ENROLLMENT_START_AT = new Date(Date.now() - 60000).toISOString();
    process.env.AUTH_MFA_ENROLLMENT_WINDOW_HOURS = '24';
    process.env.AUTH_STEP_UP_ENABLED = 'false';

    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    let ready = false;
    for (let i = 0; i < 100 && !ready; i++) {
      try {
        const logs = spawnSync('docker', ['logs', container], { encoding: 'utf8' });
        const combined = `${logs.stdout || ''}${logs.stderr || ''}`;
        if (combined.split('database system is ready to accept connections').length - 1 >= 2) {
          await pool.query('SELECT 1');
          ready = true;
        }
      } catch {
        // The disposable database may still be starting.
      }
      if (!ready) await new Promise((resolve) => setTimeout(resolve, 300));
    }
    if (!ready) throw new Error('Ephemeral database did not start');

    await pool.query(`
      CREATE TABLE users (
        id integer PRIMARY KEY,
        name text,
        email text UNIQUE,
        password text,
        password_hash text,
        role text,
        is_active boolean,
        status text,
        phone text,
        enterprise_id text,
        last_login timestamptz,
        password_changed_at timestamptz,
        auth_epoch integer NOT NULL DEFAULT 0
      );
      CREATE TABLE password_audit (
        id serial PRIMARY KEY,
        event text NOT NULL,
        user_id integer,
        role text,
        ip_address text,
        surface text,
        detail text,
        created_at timestamptz DEFAULT now()
      );
      CREATE TABLE user_2fa (
        user_id integer PRIMARY KEY,
        totp_secret_encrypted text,
        enabled_at timestamptz,
        backup_codes_hash jsonb,
        last_totp_step bigint,
        last_totp_used_at timestamptz,
        updated_at timestamptz DEFAULT now()
      );
      CREATE TABLE login_2fa_challenges (
        id serial PRIMARY KEY,
        temp_token_hash text NOT NULL,
        user_id integer NOT NULL,
        expires_at timestamptz NOT NULL,
        consumed_at timestamptz,
        created_at timestamptz DEFAULT now()
      );
      CREATE TABLE auth_rate_limits (
        id serial PRIMARY KEY,
        identifier varchar(255) NOT NULL,
        identifier_type varchar(50) NOT NULL,
        action varchar(50) NOT NULL,
        attempt_count integer DEFAULT 1,
        last_attempt_at timestamp DEFAULT CURRENT_TIMESTAMP,
        blocked_until timestamp,
        created_at timestamp DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT unique_rate_limit UNIQUE(identifier, identifier_type, action)
      );
      CREATE TABLE password_reset_tokens (
        id serial PRIMARY KEY,
        user_id integer NOT NULL,
        token_hash text NOT NULL,
        expires_at timestamptz NOT NULL,
        used_at timestamptz
      );
      CREATE TABLE refresh_tokens (
        id serial PRIMARY KEY,
        user_id integer,
        token_hash text,
        token_family text,
        device_info jsonb,
        ip_address text,
        user_agent text,
        expires_at timestamptz,
        revoked_at timestamptz,
        revoked_reason text
      );
    `);

    child = fork(path.resolve(__dirname, '../helpers/pg5-mfa-backend.cjs'), [], {
      env: { ...process.env },
      execArgv: ['--require', require.resolve('tsx/cjs')],
      stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    });
    const backendPort = await new Promise<number>((resolve, reject) => {
      child!.once('message', (message) => resolve((message as { port: number }).port));
      child!.once('exit', (exitCode) => reject(new Error(`Test backend exited: ${exitCode}`)));
    });
    base = `http://127.0.0.1:${backendPort}`;
  });

  afterAll(async () => {
    if (child && child.exitCode === null) child.kill();
    if (pool) await pool.end();
    if (started) spawnSync('docker', ['rm', '--force', container], { stdio: 'pipe' });
    process.env = originalEnv;
  });

  beforeEach(async () => {
    await pool.query(
      'TRUNCATE users, user_2fa, login_2fa_challenges, auth_rate_limits, refresh_tokens, password_reset_tokens, password_audit RESTART IDENTITY',
    );
    const bcrypt = require('bcryptjs');
    const hash = await bcrypt.hash('synthetic-password', 4);
    await pool.query(
      `INSERT INTO users (id, email, password_hash, role, is_active, status, auth_epoch)
       VALUES (42, 'person@example.test', $1, 'admin', true, 'active', 0),
              (43, 'other@example.test', $1, 'manager', true, 'active', 0)`,
      [hash],
    );
    await control('limits');
  });

  async function sign(claims: Record<string, unknown>, expires = 3600): Promise<string> {
    return (await control('sign', { claims, expires })).token as string;
  }

  async function enrollment(
    email = 'person@example.test',
    options: { enrollment_completion?: string } = {},
  ): Promise<string> {
    const result = await control('login', { email, ...options });
    expect(result.requires_mfa_enrollment).toBe(true);
    return result.enrollment_token as string;
  }

  function post(action: 'setup' | 'verify-setup', token: string, body: Record<string, unknown> = {}) {
    return send('POST', `/api/v1/auth/2fa/${action}`, token, body);
  }

  async function start(token: string) {
    const response = await post('setup', token);
    expect(response.status).toBe(200);
    totpSecret = response.body.data.secret;
    return response;
  }

  async function code() {
    return (await control('totp', { secret: totpSecret })).code as string;
  }

  it('completes enrollment and prevents reuse of the same and parallel enrollment tokens', async () => {
    const first = await enrollment();
    const second = await enrollment();
    await start(first);
    const completed = await post('verify-setup', first, { code: await code() });
    expect(completed.status).toBe(200);
    expect(completed.body.data.backup_codes).toHaveLength(10);

    const before = await pool.query('SELECT * FROM user_2fa WHERE user_id = 42');
    expect(before.rows[0].enabled_at).not.toBeNull();

    for (const token of [first, second]) {
      const restarted = await post('setup', token);
      expect([400, 401, 403]).toContain(restarted.status);
      expect(restarted.body.data).toBeUndefined();
      const verified = await post('verify-setup', token, { code: await code() });
      expect([400, 401, 403]).toContain(verified.status);
    }
    const after = await pool.query('SELECT * FROM user_2fa WHERE user_id = 42');
    expect(after.rows).toEqual(before.rows);
  });

  it('does not allow a full session to overwrite enabled MFA', async () => {
    const token = await enrollment();
    await start(token);
    expect((await post('verify-setup', token, { code: await code() })).status).toBe(200);
    const full = await sign({ userId: 42, role: 'admin', email: 'person@example.test' });
    const response = await post('setup', full);
    expect(response.status).toBe(400);
    const row = await pool.query('SELECT enabled_at FROM user_2fa WHERE user_id = 42');
    expect(row.rows[0].enabled_at).not.toBeNull();
  });

  it('invalidates enrollment tokens when MFA is reset', async () => {
    const token = await enrollment();
    await start(token);
    expect((await post('verify-setup', token, { code: await code() })).status).toBe(200);
    await control('reset');
    expect((await post('setup', token)).status).toBe(401);

    const fresh = await enrollment();
    await start(fresh);
  });

  it('invalidates pending enrollment tokens after an administrative reset', async () => {
    const token = await enrollment();
    await control('reset');
    expect((await post('setup', token)).status).toBe(401);
  });

  it('rejects enrollment tokens as full sessions and preserves normal access tokens', async () => {
    const token = await enrollment();
    const denied = await send('GET', '/protected', token);
    expect(denied.status).toBe(401);

    const session = await send('GET', '/api/v1/auth/session', token);
    expect(session.status).toBe(403);
    expect(session.body.authenticated).toBe(false);

    const full = await sign({ userId: 42, role: 'admin' });
    expect((await send('GET', '/protected', full)).status).toBe(200);
    expect((await send('GET', '/api/v1/auth/session', full)).status).toBe(200);
  });

  it('binds enrollment to the user identified by the token', async () => {
    const token = await enrollment();
    const response = await post('setup', token, { userId: 43, role: 'manager' });
    expect(response.status).toBe(200);
    const rows = await pool.query('SELECT user_id FROM user_2fa ORDER BY user_id');
    expect(rows.rows).toEqual([{ user_id: 42 }]);
  });

  it.each(['inactive', 'role changed', 'deleted'])('denies enrollment when the user is %s', async (condition) => {
    const token = await enrollment();
    await start(token);
    if (condition === 'inactive') await pool.query('UPDATE users SET is_active = false WHERE id = 42');
    if (condition === 'role changed') await pool.query('UPDATE users SET role = $1 WHERE id = 42', ['user']);
    if (condition === 'deleted') await pool.query('DELETE FROM users WHERE id = 42');

    expect((await post('setup', token)).status).toBe(403);
    expect((await post('verify-setup', token, { code: await code() })).status).toBe(403);
    const row = await pool.query('SELECT enabled_at FROM user_2fa WHERE user_id = 42');
    expect(row.rows[0].enabled_at).toBeNull();
  });

  it('rejects expired and unregistered enrollment tokens', async () => {
    const expired = await sign({ userId: 42, role: 'admin', purpose: 'mfa_enrollment' }, -10);
    expect((await post('setup', expired)).status).toBe(401);
    const unregistered = await sign({ userId: 42, role: 'admin', purpose: 'mfa_enrollment', jti: 'unregistered' });
    expect((await post('setup', unregistered)).status).toBe(401);
  });

  it('allows only one concurrent completion', async () => {
    const token = await enrollment();
    await start(token);
    const current = await code();
    const responses = await Promise.all([
      post('verify-setup', token, { code: current }),
      post('verify-setup', token, { code: current }),
    ]);
    expect(responses.filter((response) => response.status === 200)).toHaveLength(1);
  });

  it('omits session tokens when login registered backup-only completion', async () => {
    const token = await enrollment('person@example.test', { enrollment_completion: 'backup_codes_only' });
    await start(token);
    const response = await post('verify-setup', token, { code: await code() });
    expect(response.status).toBe(200);
    expect(response.body.data.backup_codes).toHaveLength(10);
    expect(response.body.data.access_token).toBeUndefined();
    expect(response.body.data.refresh_token).toBeUndefined();
    const refresh = await pool.query('SELECT * FROM refresh_tokens');
    expect(refresh.rows).toHaveLength(0);
  });

  it('invalidates only the affected user enrollment tokens after a password reset', async () => {
    const token = await enrollment();
    const other = await enrollment('other@example.test');
    await pool.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES (42, $1, now() + interval '10 minutes')`,
      [require('crypto').createHash('sha256').update('synthetic-reset').digest('hex')],
    );
    const invalid = await control('password-reset', { token: 'invalid-reset' });
    expect(invalid.error).toBe('invalid_token');
    await start(token);

    const reset = await control('password-reset', { token: 'synthetic-reset' });
    expect(reset.error).toBeUndefined();
    expect((await post('setup', token)).status).toBe(401);
    expect((await post('verify-setup', token, { code: await code() })).status).toBe(401);
    await start(other);
  });

  it('does not issue an enrollment token if the password changes during login', async () => {
    const result = await control('login-with-password-change');
    expect(result.enrollment_token).toBeUndefined();
    expect(result.status).toBe(403);
    const rows = await pool.query('SELECT id FROM login_2fa_challenges WHERE user_id = 42');
    expect(rows.rows).toHaveLength(0);
  });

  it('preserves password reset when the MFA challenge table is absent', async () => {
    await pool.query('ALTER TABLE login_2fa_challenges RENAME TO login_2fa_challenges_saved');
    try {
      await pool.query(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
         VALUES (42, $1, now() + interval '10 minutes')`,
        [require('crypto').createHash('sha256').update('synthetic-legacy-reset').digest('hex')],
      );
      const reset = await control('password-reset', { token: 'synthetic-legacy-reset' });
      expect(reset.error).toBeUndefined();
      expect(reset.message).toBeTruthy();
    } finally {
      await pool.query('ALTER TABLE login_2fa_challenges_saved RENAME TO login_2fa_challenges');
    }
  });

  it('limits repeated enrollment attempts', async () => {
    const token = await enrollment();
    const statuses: number[] = [];
    for (let i = 0; i < 21; i++) {
      const response = await post('verify-setup', token, { code: 'invalid' });
      statuses.push(response.status);
    }
    expect(statuses[20]).toBe(429);
  });
});
