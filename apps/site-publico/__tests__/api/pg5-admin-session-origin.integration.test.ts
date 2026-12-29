/**
 * @jest-environment node
 *
 * End-to-end administrative authentication against a disposable PostgreSQL container.
 */
import { execFileSync, fork, spawnSync, type ChildProcess } from 'child_process';
import { randomBytes } from 'crypto';
import path from 'path';
import { NextRequest } from 'next/server';
import type { Pool } from 'pg';

jest.mock('jose', () => require('../helpers/real-jose.cjs').loadRealJose());
jest.unmock('@/lib/db');

const root = path.resolve(__dirname, '../../../..');
// Use Node's own loader so Jest's automatic database mock does not replace PostgreSQL.
const nodeModule = (
  process as NodeJS.Process & {
    getBuiltinModule: (name: string) => typeof import('module');
  }
).getBuiltinModule('module');
const nativeRequire = nodeModule.createRequire(path.join(root, 'backend', 'package.json'));

const currentPassword = 'synthetic-current-password';
const newPassword = 'synthetic-new-password';

type Json = Record<string, unknown>;

describe('administrative sessions with an ephemeral database', () => {
  jest.setTimeout(120000);

  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;
  const container = `rsv360-session-test-${randomBytes(4).toString('hex')}`;
  let started = false;
  let pool: Pool;
  let child: ChildProcess | undefined;
  let totpSecret = '';
  let directLogin = false;
  let backendBase = '';

  async function totp(): Promise<{ secret: string; encrypted: string; code: string }> {
    const response = await nativeFetch(`${backendBase}/test/totp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(totpSecret ? { secret: totpSecret } : {}),
    });
    return (await response.json()) as { secret: string; encrypted: string; code: string };
  }

  let nativeFetch: typeof fetch;
  let omitEmail = false;
  let beforePasswordChange: (() => Promise<void>) | null = null;
  let passwordRequests = 0;

  let login: typeof import('@/app/api/admin/auth/login/route').POST;
  let twoFactor: typeof import('@/app/api/admin/auth/2fa/route').POST;
  let changePassword: typeof import('@/app/api/admin/auth/change-password/route').POST;
  let session: typeof import('@/app/api/admin/auth/session/route').GET;
  let clearLimits: () => void;

  async function code() {
    return (await totp()).code;
  }

  function decode(token: string): Json {
    return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
  }

  function post(route: string, body: Json, token?: string) {
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      'x-forwarded-for': '192.0.2.10',
    };
    if (token) headers.cookie = `admin_token=${token}`;
    return new NextRequest(`http://localhost/api/admin/auth/${route}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
  }

  async function authenticate(mode: 'login' | '2fa'): Promise<string> {
    clearLimits();
    await pool.query('UPDATE user_2fa SET last_totp_step = NULL');
    await pool.query('UPDATE user_2fa SET enabled_at = $1 WHERE user_id = 42', [
      mode === '2fa' ? new Date() : null,
    ]);
    directLogin = mode === 'login';
    const response = await login(
      post('login', { email: 'person@example.test', password: currentPassword }),
    );
    expect(response.status).toBe(200);
    if (mode === 'login') {
      const token = response.cookies.get('admin_token')?.value;
      expect(token).toBeDefined();
      return token as string;
    }
    const body = (await response.json()) as { data: { temp_token: string } };
    expect(body.data.temp_token).toBeDefined();
    const verified = await twoFactor(
      post('2fa', { temp_token: body.data.temp_token, code: await code() }),
    );
    expect(verified.status).toBe(200);
    const token = verified.cookies.get('admin_token')?.value;
    expect(token).toBeDefined();
    return token as string;
  }

  async function change(token: string, extra: Json = {}) {
    await pool.query('UPDATE user_2fa SET enabled_at = COALESCE(enabled_at, now()), last_totp_step = NULL');
    return changePassword(
      post(
        'change-password',
        {
          current_password: currentPassword,
          new_password: newPassword,
          totp_code: await code(),
          ...extra,
        },
        token,
      ),
    );
  }

  async function passwords() {
    const result = await pool.query('SELECT id, password_hash FROM users ORDER BY id');
    return result.rows;
  }

  beforeAll(async () => {
    execFileSync(
      'docker',
      [
        'run', '--detach', '--rm', '--name', container,
        '-e', 'POSTGRES_HOST_AUTH_METHOD=trust',
        '-e', 'POSTGRES_DB=session_test',
        '-p', '127.0.0.1::5432',
        'postgres:16-alpine',
      ],
      { stdio: 'pipe' },
    );
    started = true;
    const mapping = execFileSync('docker', ['port', container, '5432/tcp'], { encoding: 'utf8' }).trim();
    const port = Number(mapping.split('\n')[0].trim().split(':').pop());
    if (!port || [5432, 5433].includes(port)) throw new Error('Unexpected test database port');

    process.env.DATABASE_URL = `postgresql://postgres@127.0.0.1:${port}/session_test`;
    process.env.REDIS_URL = 'redis://127.0.0.1:5998';
    process.env.ADMIN_JWT_SECRET = 'synthetic-admin-session-secret-for-tests';
    process.env.JWT_SECRET = 'synthetic-backend-session-secret-for-tests';
    process.env.JWT_REFRESH_SECRET = 'synthetic-backend-refresh-secret-for-tests';
    process.env.ADMIN_LOGIN_PASSWORD = 'synthetic-special-password';
    process.env.ADMIN_LOGIN_EMAIL = 'special@example.test';
    process.env.AUTH_MFA_ENFORCE = 'true';
    process.env.AUTH_LOGIN_PROTECTION_ENABLED = 'false';
    process.env.AUTH_STEP_UP_ENABLED = 'false';

    const pg = nativeRequire('pg') as typeof import('pg');
    pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
    let ready = false;
    for (let i = 0; i < 100 && !ready; i++) {
      try {
        // The official image starts a temporary server during initialization.
        const logs = spawnSync('docker', ['logs', container], { encoding: 'utf8' });
        const combined = `${logs.stdout || ''}\n${logs.stderr || ''}`;
        const readyCount = combined.split('database system is ready to accept connections').length - 1;
        if (readyCount >= 2) {
          await pool.query('SELECT 1');
          ready = true;
        } else {
          await new Promise((resolve) => setTimeout(resolve, 300));
        }
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    }
    if (!ready) throw new Error('Ephemeral database did not start');

    await pool.query(`
      CREATE TABLE users (
        id serial PRIMARY KEY,
        name varchar(255),
        email varchar(255) UNIQUE,
        password varchar(255),
        password_hash varchar(255),
        role varchar(50),
        is_active boolean DEFAULT true,
        last_login timestamp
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
        consumed_at timestamptz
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

    const bcrypt = nativeRequire('bcryptjs') as { hash: (value: string, rounds: number) => Promise<string> };
    const hash = await bcrypt.hash(currentPassword, 4);
    await pool.query(
      `INSERT INTO users (id, name, email, password_hash, role, is_active) VALUES
       (1, 'Special', 'special@example.test', $1, 'admin', true),
       (42, 'Person', 'person@example.test', $1, 'admin', true)`,
      [hash],
    );
    nativeFetch = nativeRequire('undici').fetch as typeof fetch;
    child = fork(path.join(root, 'apps', 'site-publico', '__tests__', 'helpers', 'admin-session-backend.cjs'), [], {
      env: { ...process.env },
      stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    });
    const backendPort = await new Promise<number>((resolve, reject) => {
      child!.once('message', (message) => resolve((message as { port: number }).port));
      child!.once('exit', (exitCode) => reject(new Error(`Test backend exited: ${exitCode}`)));
    });
    backendBase = `http://127.0.0.1:${backendPort}`;
    process.env.BACKEND_INTERNAL_URL = backendBase;
    process.env.AUTH_V1_BASE_URL = backendBase;

    const initialTotp = await totp();
    totpSecret = initialTotp.secret;
    for (const id of [1, 42]) {
      await pool.query(
        'INSERT INTO user_2fa (user_id, totp_secret_encrypted, enabled_at) VALUES ($1, $2, now())',
        [id, initialTotp.encrypted],
      );
    }

    global.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const target = String(input);
      if (!target.startsWith(backendBase)) throw new Error('Unexpected request in integration test');
      let requestInit = init;
      if (target.endsWith('/api/v1/auth/login')) {
        requestInit = {
          ...init,
          body: JSON.stringify({ ...JSON.parse(String(init?.body)), testDirectLogin: directLogin }),
        };
      }
      if (target.endsWith('/api/v1/auth/change-password')) {
        passwordRequests += 1;
        if (beforePasswordChange) {
          const hook = beforePasswordChange;
          beforePasswordChange = null;
          await hook();
        }
      }
      const response = await nativeFetch(input, requestInit);
      if (omitEmail && (target.endsWith('/api/v1/auth/login') || target.endsWith('/api/v1/auth/2fa/verify'))) {
        const body = (await response.json()) as { data?: { user?: Json } };
        if (body.data?.user) {
          await pool.query('UPDATE users SET email = NULL WHERE id = 42');
          body.data.user.email = null;
        }
        return new Response(JSON.stringify(body), {
          status: response.status,
          headers: { 'content-type': 'application/json' },
        });
      }
      return response;
    }) as typeof fetch;

    const db = require('@/lib/db') as typeof import('@/lib/db');
    db.__setMockPool(pool);
    const loginRoute = require('@/app/api/admin/auth/login/route') as typeof import('@/app/api/admin/auth/login/route');
    login = loginRoute.POST;
    clearLimits = loginRoute.clearAdminLoginRateLimitStoreForTests;
    twoFactor = (require('@/app/api/admin/auth/2fa/route') as typeof import('@/app/api/admin/auth/2fa/route')).POST;
    changePassword = (
      require('@/app/api/admin/auth/change-password/route') as typeof import('@/app/api/admin/auth/change-password/route')
    ).POST;
    session = (require('@/app/api/admin/auth/session/route') as typeof import('@/app/api/admin/auth/session/route')).GET;
  });

  beforeEach(async () => {
    omitEmail = false;
    beforePasswordChange = null;
    passwordRequests = 0;
    await pool.query("UPDATE users SET email = NULL");
    await pool.query(
      `UPDATE users SET email = CASE id WHEN 1 THEN 'special@example.test' ELSE 'person@example.test' END,
                        is_active = true`,
    );
  });

  afterAll(async () => {
    try {
      if (child) child.kill();
      if (pool) await pool.end();
    } finally {
      if (started) {
        try {
          execFileSync('docker', ['rm', '--force', container], { stdio: 'pipe' });
        } catch {
          // The container may already have stopped.
        }
      }
      process.env = originalEnv;
      global.fetch = originalFetch;
    }
  });

  it.each(['login', '2fa'] as const)(
    '%s without email never changes another account password',
    async (mode) => {
      const before = await passwords();
      omitEmail = true;
      const token = await authenticate(mode);
      expect(decode(token)).toMatchObject({ sub: '42', session_origin: 'database' });
      expect(decode(token)).not.toHaveProperty('email');

      const response = await change(token, { email: 'special@example.test', expected_user_id: 1 });
      expect(response.status).toBe(401);
      expect(passwordRequests).toBe(0);
      expect(await passwords()).toEqual(before);
    },
  );

  it.each(['login', '2fa'] as const)('%s denies password change after the email changes', async (mode) => {
    const before = await passwords();
    const token = await authenticate(mode);
    await pool.query("UPDATE users SET email = 'changed@example.test' WHERE id = 42");
    await pool.query("UPDATE users SET email = 'person@example.test' WHERE id = 1");

    expect((await change(token)).status).toBe(401);
    expect(passwordRequests).toBe(0);
    expect(await passwords()).toEqual(before);
  });

  it('denies password change if the email is reassigned before the backend processes it', async () => {
    const before = await passwords();
    const token = await authenticate('2fa');
    beforePasswordChange = async () => {
      await pool.query("UPDATE users SET email = 'changed@example.test' WHERE id = 42");
      await pool.query("UPDATE users SET email = 'person@example.test' WHERE id = 1");
    };
    expect((await change(token)).status).toBe(401);
    expect(passwordRequests).toBe(1);
    expect(await passwords()).toEqual(before);
  });

  it('validates current and legacy activity columns in PostgreSQL', async () => {
    const token = await authenticate('login');
    const check = async () =>
      (
        await session(
          new NextRequest('http://localhost/api/admin/auth/session', {
            headers: { cookie: `admin_token=${token}` },
          }),
        )
      ).status;

    expect(await check()).toBe(200);
    await pool.query('UPDATE users SET is_active = NULL WHERE id = 42');
    expect(await check()).toBe(401);
    await pool.query('UPDATE users SET is_active = true WHERE id = 42');

    await pool.query('ALTER TABLE users ADD COLUMN status varchar(50)');
    try {
      expect(await check()).toBe(401);
      await pool.query("UPDATE users SET status = 'active' WHERE id = 42");
      expect(await check()).toBe(200);
      await pool.query('UPDATE users SET is_active = false WHERE id = 42');
      expect(await check()).toBe(401);

      await pool.query('ALTER TABLE users RENAME COLUMN is_active TO saved_is_active');
      try {
        expect(await check()).toBe(200);
        await pool.query("UPDATE users SET status = 'suspended' WHERE id = 42");
        expect(await check()).toBe(401);
      } finally {
        await pool.query('ALTER TABLE users RENAME COLUMN saved_is_active TO is_active');
      }
    } finally {
      await pool.query('ALTER TABLE users DROP COLUMN status');
    }
  });

  it('changes only the authenticated user password', async () => {
    const before = await passwords();
    const token = await authenticate('2fa');
    const response = await change(token, { email: 'special@example.test', expected_user_id: 1 });
    expect(response.status).toBe(200);
    const after = await passwords();
    expect(after[0]).toEqual(before[0]);
    expect(after[1].password_hash).not.toBe(before[1].password_hash);
    const bcrypt = nativeRequire('bcryptjs') as {
      compare: (value: string, hash: string) => Promise<boolean>;
    };
    expect(await bcrypt.compare(newPassword, String(after[1].password_hash))).toBe(true);
  });
});
