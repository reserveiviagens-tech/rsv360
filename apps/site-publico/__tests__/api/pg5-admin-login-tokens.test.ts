/**
 * @jest-environment node
 */
import fs from 'fs';
import path from 'path';
import { inspect } from 'util';
import { NextRequest } from 'next/server';
import type { Pool } from 'pg';
import { POST as login, clearAdminLoginRateLimitStoreForTests } from '@/app/api/admin/auth/login/route';
import { POST as twoFactor } from '@/app/api/admin/auth/2fa/route';
import { GET as session } from '@/app/api/admin/auth/session/route';
import { verifyAdminApiRequest } from '@/lib/admin-api-auth';
import { verifyAdminToken } from '@/lib/admin-token';

jest.mock('jose', () => require('../helpers/real-jose.cjs').loadRealJose());
jest.unmock('@/lib/db');

const access = 'synthetic-backend-access-token';
const refresh = 'synthetic-backend-refresh-token';
const internal = 'synthetic-internal-secret';
const challenge = 'synthetic-mfa-challenge';
const enrollment = [
  Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'),
  Buffer.from(
    JSON.stringify({
      userId: 42,
      role: 'admin',
      purpose: 'mfa_enrollment',
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  ).toString('base64url'),
  'synthetic-signature',
].join('.');

type Data = Record<string, unknown>;
const originalEnv = { ...process.env };
const originalFetch = global.fetch;
const fetchMock = jest.fn();
let dbUnavailable = false;
let user: Data;
let logs: string[];

function backendData(extra: Data = {}): Data {
  return {
    user: { id: 42, role: user.role, email: 'person@example.test', internal },
    access_token: access,
    refresh_token: refresh,
    accessToken: access,
    refreshToken: refresh,
    nested: { token: internal },
    ...extra,
  };
}

function reply(body: unknown, status = 200) {
  fetchMock.mockImplementation(async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    }),
  );
}

function post(kind: 'login' | '2fa', body: Data = {}) {
  const defaults =
    kind === 'login'
      ? { email: 'person@example.test', password: 'synthetic-password' }
      : { temp_token: challenge, code: '123456' };
  return new NextRequest(`http://localhost:3000/api/admin/auth/${kind}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...defaults, ...body }),
  });
}

function cookieHeaders(response: Response): string {
  const headers = response.headers as Headers & { getSetCookie?: () => string[] };
  return headers.getSetCookie ? headers.getSetCookie().join('\n') : headers.get('set-cookie') ?? '';
}

async function checkResponse(response: Response) {
  const text = await response.text();
  const exposed = [text, cookieHeaders(response), response.headers.get('location') ?? '', logs.join('\n')].join('\n');
  for (const value of [access, refresh, internal]) {
    expect(exposed).not.toContain(value);
  }
  return JSON.parse(text) as Data;
}

function adminCookie(response: Response): string | undefined {
  const match = /(?:^|\n)admin_token=([^;]*)/.exec(cookieHeaders(response));
  return match?.[1];
}

beforeEach(() => {
  process.env = {
    ...originalEnv,
    ADMIN_JWT_SECRET: 'synthetic-admin-session-secret-for-tests',
    ADMIN_LOGIN_PASSWORD: 'synthetic-emergency-password',
    AUTH_MFA_ENFORCE: 'true',
    AUTH_LOGIN_PROTECTION_ENABLED: 'false',
  };
  clearAdminLoginRateLimitStoreForTests();
  dbUnavailable = false;
  user = { id: 42, role: 'admin', is_active: true, email: 'person@example.test' };
  logs = [];
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
  reply({ success: true, data: backendData() });

  const pool = {
    query: async () => {
      if (dbUnavailable) throw new Error('synthetic database failure');
      return {
        rows: [
          {
            ...user,
            has_status: false,
            has_is_active: true,
            status: null,
          },
        ],
      };
    },
  };
  const db = require('@/lib/db') as typeof import('@/lib/db');
  db.__setMockPool(pool as unknown as Pool);

  for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    jest.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      logs.push(args.map((arg) => (typeof arg === 'string' ? arg : inspect(arg))).join(' '));
    });
  }
});

afterEach(() => {
  process.env = { ...originalEnv };
  global.fetch = originalFetch;
  jest.restoreAllMocks();
});

describe('administrative login token protection', () => {
  it.each([true, false])('returns no backend tokens after successful login (wrapped=%s)', async (wrapped) => {
    reply(wrapped ? { success: true, data: backendData() } : backendData());
    const response = await login(post('login'));
    expect(response.status).toBe(200);
    expect(await checkResponse(response)).toEqual({ success: true });
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(cookieHeaders(response)).toMatch(/HttpOnly/i);
    expect(cookieHeaders(response)).toMatch(/SameSite=lax/i);
    expect(await verifyAdminToken(adminCookie(response))).toMatchObject({
      sub: '42',
      role: 'admin',
      session_origin: 'database',
    });
  });

  it('preserves the MFA challenge without forwarding other fields', async () => {
    reply({
      success: true,
      data: backendData({ requires_2fa: true, temp_token: challenge, expires_in: 300 }),
    });
    const response = await login(post('login'));
    expect(await checkResponse(response)).toEqual({
      success: true,
      data: { requires_2fa: true, temp_token: challenge, expires_in: 300 },
    });
    expect(adminCookie(response)).toBeUndefined();
  });

  it('preserves MFA enrollment without forwarding other fields', async () => {
    reply({
      success: true,
      data: backendData({
        requires_mfa_enrollment: true,
        enrollment_token: enrollment,
        expires_in: 3600,
      }),
    });
    const response = await login(post('login'));
    const body = await checkResponse(response);
    expect(body).toEqual({
      success: true,
      data: { requires_mfa_enrollment: true, expires_in: 3600 },
    });
    expect(JSON.stringify(body)).not.toContain(enrollment);
    expect(cookieHeaders(response)).toContain(`admin_mfa_enrollment=${enrollment}`);
    expect(cookieHeaders(response)).toMatch(/HttpOnly/i);
    expect(adminCookie(response)).toBeUndefined();
  });

  it.each<Data>([
    { requires_2fa: true, temp_token: { access_token: access } },
    { requires_2fa: true, temp_token: access },
    { requires_mfa_enrollment: true, enrollment_token: refresh },
    { requires_2fa: true },
  ])('rejects an invalid MFA challenge %#', async (extra) => {
    reply({ success: true, data: backendData(extra) });
    const response = await login(post('login'));
    expect(response.status).toBe(502);
    await checkResponse(response);
    expect(adminCookie(response)).toBeUndefined();
  });

  it.each([401, 403, 423, 429, 500, 503])('returns a fixed error for backend login status %s', async (status) => {
    reply({ success: false, error: `${access} ${refresh}`, details: internal }, status);
    const response = await login(post('login'));
    expect(response.status).toBe(status);
    const body = await checkResponse(response);
    expect(body.success).toBe(false);
    expect(typeof body.error).toBe('string');
    expect(adminCookie(response)).toBeUndefined();
  });

  it('denies a regular user', async () => {
    user.role = 'user';
    const response = await login(post('login'));
    expect(response.status).toBe(403);
    await checkResponse(response);
    expect(adminCookie(response)).toBeUndefined();
  });

  it.each(['login', '2fa'] as const)('denies %s when the database is unavailable', async (kind) => {
    dbUnavailable = true;
    const response = kind === 'login' ? await login(post(kind)) : await twoFactor(post(kind));
    expect(response.status).toBe(403);
    await checkResponse(response);
    expect(adminCookie(response)).toBeUndefined();
  });

  it.each(['login', '2fa'] as const)('denies %s for an invalid user id', async (kind) => {
    reply({ success: true, data: backendData({ user: { role: 'admin' } }) });
    const response = kind === 'login' ? await login(post(kind)) : await twoFactor(post(kind));
    expect(response.status).toBe(403);
    await checkResponse(response);
    expect(adminCookie(response)).toBeUndefined();
  });

  it.each(['login', '2fa'] as const)('hides network exceptions during %s', async (kind) => {
    fetchMock.mockRejectedValue(new Error(`${access} ${refresh} ${internal}`));
    const response = kind === 'login' ? await login(post(kind)) : await twoFactor(post(kind));
    expect(response.status).toBe(500);
    await checkResponse(response);
    expect(adminCookie(response)).toBeUndefined();
  });

  it.each(['login', '2fa'] as const)('keeps the authenticated identity during %s', async (kind) => {
    const body = {
      id: 1,
      sub: 'emergency_admin',
      role: 'manager',
      session_origin: 'emergency_admin',
      access_token: access,
      refresh_token: refresh,
    };
    const response = kind === 'login' ? await login(post(kind, body)) : await twoFactor(post(kind, body));
    expect(response.status).toBe(200);
    expect(await checkResponse(response)).toEqual({ success: true });
    expect(await verifyAdminToken(adminCookie(response))).toMatchObject({
      sub: '42',
      role: 'admin',
      session_origin: 'database',
    });
    for (const [url] of fetchMock.mock.calls) {
      expect(String(url)).not.toContain(access);
      expect(String(url)).not.toContain(refresh);
      expect(String(url)).not.toContain(challenge);
    }
  });

  it.each([401, 429, 500])('hides backend errors during MFA verification: %s', async (status) => {
    reply({ success: false, error: { access_token: access, refresh_token: refresh, internal } }, status);
    const response = await twoFactor(post('2fa'));
    expect(response.status).toBe(status);
    await checkResponse(response);
    expect(adminCookie(response)).toBeUndefined();
  });

  it('allows cookie and bearer use of the resulting administrative session', async () => {
    const response = await twoFactor(post('2fa'));
    const token = adminCookie(response)!;
    await checkResponse(response);

    const cookieRequest = new NextRequest('http://localhost:3000/api/admin/auth/session', {
      headers: { cookie: `admin_token=${token}` },
    });
    const current = await session(cookieRequest);
    expect(await checkResponse(current)).toEqual({ authenticated: true, role: 'admin', sub: '42' });

    const bearerRequest = new NextRequest('http://localhost:3000/api/admin/auth/session', {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(await verifyAdminApiRequest(bearerRequest)).toMatchObject({ sub: '42', session_origin: 'database' });

    const backendRequest = new NextRequest('http://localhost:3000/api/admin/auth/session', {
      headers: { authorization: `Bearer ${access}` },
    });
    expect(await verifyAdminApiRequest(backendRequest)).toBeNull();
  });

  it('preserves the separate emergency login', async () => {
    process.env.AUTH_MFA_ENFORCE = 'false';
    const response = await login(post('login', { password: 'synthetic-emergency-password' }));
    expect(await checkResponse(response)).toEqual({ success: true });
    expect(await verifyAdminToken(adminCookie(response))).toMatchObject({
      sub: 'emergency_admin',
      session_origin: 'emergency_admin',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not store authentication tokens in browser storage on the admin login page', () => {
    const page = fs.readFileSync(path.resolve(__dirname, '../../app/admin/login/page.tsx'), 'utf8');
    expect(page).not.toMatch(/localStorage|sessionStorage|document\.cookie/);
    expect(page).not.toMatch(/access_token|refresh_token/);
  });
});
