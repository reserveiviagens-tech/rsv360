/**
 * @jest-environment node
 */
import fs from 'fs';
import path from 'path';
import { inspect } from 'util';
import { NextRequest } from 'next/server';
import type { Pool } from 'pg';
import { POST as login, clearAdminLoginRateLimitStoreForTests } from '@/app/api/admin/auth/login/route';
import { verifyAdminToken } from '@/lib/admin-token';

jest.mock('jose', () => require('../helpers/real-jose.cjs').loadRealJose());
jest.unmock('@/lib/db');

type Data = Record<string, unknown>;
type Handler = (request: NextRequest) => Promise<Response>;

function encode(value: unknown) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}
function syntheticToken(purpose = 'mfa_enrollment', role = 'admin', exp = Math.floor(Date.now() / 1000) + 3600) {
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ userId: 42, role, purpose, exp })}.synthetic-signature`;
}

const access = 'synthetic-backend-access-token';
const refresh = 'synthetic-backend-refresh-token';
const qr = 'data:image/png;base64,AAAA';
const recovery = ['synthetic-recovery-one', 'synthetic-recovery-two'];
const cookieName = 'admin_mfa_enrollment';

const originalEnv = { ...process.env };
const originalFetch = global.fetch;
const fetchMock = jest.fn();
let enrollment: string;
let logs: string[];
let user: Data;
let dbUnavailable: boolean;

function reply(body: unknown, status = 200) {
  fetchMock.mockImplementation(async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json', 'set-cookie': `backend=${refresh}` },
    }),
  );
}

function setCookies(response: Response): string[] {
  return response.headers.getSetCookie();
}

function cookieValue(response: Response, name: string): string | undefined {
  const line = setCookies(response).find((item) => item.startsWith(`${name}=`));
  return line?.slice(name.length + 1).split(';')[0];
}

async function safeBody(response: Response): Promise<Data> {
  const text = await response.text();
  const exposed = [text, logs.join('\n'), response.headers.get('location') ?? ''].join('\n');
  for (const secret of [access, refresh, enrollment]) expect(exposed).not.toContain(secret);
  for (const cookie of setCookies(response)) {
    expect(cookie).not.toContain(access);
    expect(cookie).not.toContain(refresh);
  }
  expect(response.headers.get('cache-control')).toBe('no-store');
  return JSON.parse(text) as Data;
}

function loginRequest() {
  return new NextRequest('http://localhost:3000/api/admin/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'person@example.test', password: 'synthetic-password' }),
  });
}

async function call(
  action: 'setup' | 'verify',
  options: {
    cookie?: string | null;
    origin?: string | null;
    body?: unknown;
    query?: string;
    headers?: Record<string, string>;
  } = {},
): Promise<Response> {
  const file = path.resolve(__dirname, `../../app/api/admin/auth/mfa-enroll/${action}/route.ts`);
  expect(fs.existsSync(file)).toBe(true);
  const route =
    action === 'setup'
      ? (require('@/app/api/admin/auth/mfa-enroll/setup/route') as { POST: Handler })
      : (require('@/app/api/admin/auth/mfa-enroll/verify/route') as { POST: Handler });

  const headers: Record<string, string> = { 'content-type': 'application/json', ...options.headers };
  if (options.origin !== null) headers.origin = options.origin ?? 'http://localhost:3000';
  if (options.cookie !== null) headers.cookie = `${cookieName}=${options.cookie ?? enrollment}`;
  return route.POST(
    new NextRequest(`http://localhost:3000/api/admin/auth/mfa-enroll/${action}${options.query ?? ''}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(options.body ?? (action === 'verify' ? { code: '123456' } : {})),
    }),
  );
}

beforeEach(() => {
  process.env = {
    ...originalEnv,
    ADMIN_JWT_SECRET: 'synthetic-admin-session-secret-for-tests',
    AUTH_MFA_ENFORCE: 'true',
    AUTH_LOGIN_PROTECTION_ENABLED: 'false',
    CORS_ORIGIN: 'http://localhost:3000',
  };
  enrollment = syntheticToken();
  user = { id: 42, role: 'admin', is_active: true, email: 'person@example.test' };
  dbUnavailable = false;
  logs = [];
  clearAdminLoginRateLimitStoreForTests();
  const helper = path.resolve(__dirname, '../../lib/admin-mfa-enrollment.ts');
  if (fs.existsSync(helper)) {
    (require('@/lib/admin-mfa-enrollment') as { clearMfaEnrollmentLimitsForTests: () => void })
      .clearMfaEnrollmentLimitsForTests();
  }
  const pool = {
    query: async () => {
      if (dbUnavailable) throw new Error('synthetic database failure');
      return { rows: [{ ...user, has_status: false, has_is_active: true, status: null }] };
    },
  };
  const db = require('@/lib/db') as typeof import('@/lib/db');
  db.__setMockPool(pool as unknown as Pool);
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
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

describe('administrative MFA enrollment server flow', () => {
  it('stores the enrollment token only in a restricted HttpOnly cookie', async () => {
    reply({
      success: true,
      data: {
        requires_mfa_enrollment: true,
        enrollment_token: enrollment,
        expires_in: 3600,
        access_token: access,
        refresh_token: refresh,
      },
    });
    const response = await login(loginRequest());
    expect(response.status).toBe(200);
    expect(await safeBody(response)).toEqual({
      success: true,
      data: { requires_mfa_enrollment: true, expires_in: 3600 },
    });
    expect(cookieValue(response, cookieName)).toBe(enrollment);
    const cookie = setCookies(response).find((item) => item.startsWith(`${cookieName}=`)) ?? '';
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=strict/i);
    expect(cookie).toMatch(/Path=\/api\/admin\/auth\/mfa-enroll/i);
    expect(cookie).toMatch(/Max-Age=3600/i);
    expect(cookieValue(response, 'admin_token')).toBeUndefined();
    expect(await verifyAdminToken(enrollment)).toBeNull();
  });

  it('clears a previous enrollment cookie when login requires a normal MFA challenge', async () => {
    reply({ success: true, data: { requires_2fa: true, temp_token: 'synthetic-challenge', expires_in: 300 } });
    const response = await login(loginRequest());
    expect(await safeBody(response)).toEqual({
      success: true,
      data: { requires_2fa: true, temp_token: 'synthetic-challenge', expires_in: 300 },
    });
    const cookie = setCookies(response).find((item) => item.startsWith(`${cookieName}=`)) ?? '';
    expect(cookie).toMatch(/Max-Age=0/i);
  });

  it('returns only the QR code when starting enrollment', async () => {
    reply({
      success: true,
      data: {
        qr_code: qr,
        secret: 'synthetic-totp-secret',
        otpauth_url: 'otpauth://synthetic',
        access_token: access,
        refresh_token: refresh,
      },
    });
    const response = await call('setup');
    expect(response.status).toBe(200);
    expect(await safeBody(response)).toEqual({ success: true, data: { qr_code: qr } });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/auth\/2fa\/setup$/);
    expect(url).not.toContain(enrollment);
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${enrollment}`);
  });

  it('returns only recovery codes and clears the enrollment cookie after completion', async () => {
    reply({
      success: true,
      data: {
        backup_codes: recovery,
        access_token: access,
        refresh_token: refresh,
        user: { id: 42, role: 'admin' },
      },
    });
    const response = await call('verify', {
      body: { code: '123456', userId: 1, role: 'manager', enrollment_token: access },
    });
    expect(response.status).toBe(200);
    expect(await safeBody(response)).toEqual({ success: true, data: { backup_codes: recovery } });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/auth\/2fa\/verify-setup$/);
    expect(init.body).toBe(JSON.stringify({ code: '123456' }));
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${enrollment}`);
    expect(setCookies(response).find((item) => item.startsWith(`${cookieName}=`))).toMatch(/Max-Age=0/i);
    expect(cookieValue(response, 'admin_token')).toBeUndefined();
  });

  it.each(['setup', 'verify'] as const)('rejects %s without the enrollment cookie', async (action) => {
    const response = await call(action, {
      cookie: null,
      query: `?token=${enrollment}`,
      headers: { authorization: `Bearer ${enrollment}` },
      body: { code: '123456', enrollment_token: enrollment },
    });
    expect(response.status).toBe(401);
    await safeBody(response);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([null, 'https://untrusted.example.test'])('rejects cross-site or missing origin: %s', async (origin) => {
    for (const action of ['setup', 'verify'] as const) {
      const response = await call(action, { origin });
      expect(response.status).toBe(403);
      await safeBody(response);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['wrong purpose', () => syntheticToken('access')],
    ['regular user', () => syntheticToken('mfa_enrollment', 'user')],
    ['expired', () => syntheticToken('mfa_enrollment', 'admin', 1)],
    ['malformed', () => 'malformed'],
  ])('rejects an invalid enrollment cookie: %s', async (_name, make) => {
    const response = await call('setup', { cookie: make() });
    expect(response.status).toBe(401);
    await safeBody(response);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(['inactive', 'changed role', 'database unavailable'])('denies enrollment when %s', async (condition) => {
    if (condition === 'inactive') user.is_active = false;
    if (condition === 'changed role') user.role = 'manager';
    if (condition === 'database unavailable') dbUnavailable = true;
    const response = await call('setup');
    expect(response.status).toBe(403);
    await safeBody(response);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(['', 'abc', 123456, '1234567'])('rejects invalid verification input %#', async (code) => {
    const response = await call('verify', { body: { code } });
    expect(response.status).toBe(400);
    await safeBody(response);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('allows another attempt after an invalid verification code', async () => {
    reply({ success: false, error: `${access} ${refresh} ${enrollment}` }, 401);
    const response = await call('verify');
    expect(response.status).toBe(401);
    expect(await safeBody(response)).toEqual({ success: false, error: 'Código inválido.' });
    expect(setCookies(response)).toEqual([]);
  });

  it.each(['setup', 'verify'] as const)('hides backend failures during %s', async (action) => {
    reply({ success: false, error: `${access} ${refresh} ${enrollment}` }, 500);
    const failed = await call(action);
    expect(failed.status).toBe(502);
    await safeBody(failed);

    fetchMock.mockRejectedValue(new Error(`${access} ${refresh} ${enrollment}`));
    const thrown = await call(action);
    expect(thrown.status).toBe(502);
    await safeBody(thrown);

    reply({ success: true, data: { qr_code: { access }, backup_codes: [access], access_token: access } });
    const malformed = await call(action);
    expect(malformed.status).toBe(502);
    await safeBody(malformed);
  });

  it('limits repeated enrollment requests', async () => {
    reply({ success: true, data: { qr_code: qr } });
    let last: Response | undefined;
    for (let i = 0; i < 21; i++) last = await call('setup');
    expect(last?.status).toBe(429);
    await safeBody(last!);
    expect(fetchMock).toHaveBeenCalledTimes(20);
  });

  function expectCleared(response: Response) {
    const cookie = setCookies(response).find((item) => item.startsWith(`${cookieName}=`)) ?? '';
    expect(cookie).toMatch(/^admin_mfa_enrollment=;/);
    expect(cookie).toMatch(/Max-Age=0/i);
    expect(cookie).toMatch(/Path=\/api\/admin\/auth\/mfa-enroll/i);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=strict/i);
  }

  it.each(['setup', 'verify'] as const)('clears expired and malformed cookies during %s', async (action) => {
    for (const cookie of [syntheticToken('mfa_enrollment', 'admin', 1), 'malformed']) {
      const response = await call(action, { cookie });
      expect(response.status).toBe(401);
      expectCleared(response);
      await safeBody(response);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['setup', 400, false],
    ['verify', 400, false],
    ['verify', 401, true],
    ['verify', 403, true],
  ] as const)('clears the cookie after terminal %s failure (%s)', async (action, status, terminal) => {
    reply({ success: false, error: enrollment, enrollment_terminal: terminal }, status);
    const response = await call(action);
    expect(response.status).toBe(status);
    expectCleared(response);
    await safeBody(response);
  });

  it('clears the cookie when confirmation ends with an exception', async () => {
    fetchMock.mockRejectedValue(new Error('synthetic network failure'));
    const response = await call('verify');
    expect(response.status).toBe(502);
    expectCleared(response);
    await safeBody(response);
  });

  it.each([500, 502, 503])('clears the confirmation cookie after backend failure %s', async (status) => {
    reply({ success: false, error: 'synthetic failure' }, status);
    const confirmation = await call('verify');
    expect(confirmation.status).toBe(502);
    expectCleared(confirmation);
    await safeBody(confirmation);

    const setup = await call('setup');
    expect(setup.status).toBe(502);
    expect(setCookies(setup)).toEqual([]);
  });

  it('preserves the cookie for retryable failures and rejected origins', async () => {
    reply({ success: false, error: 'limited' }, 429);
    expect(setCookies(await call('verify'))).toEqual([]);
    reply({ success: false, error: 'invalid' }, 401);
    expect(setCookies(await call('verify'))).toEqual([]);
    const crossSite = await call('setup', { origin: 'https://untrusted.example.test' });
    expect(crossSite.status).toBe(403);
    expect(setCookies(crossSite)).toEqual([]);
  });

  it('requests enrollment completion without issuing session tokens', async () => {
    reply({ success: true, data: { backup_codes: recovery } });
    const response = await call('verify', { headers: { 'X-RSV-Enrollment-Only': 'false' } });
    expect(response.status).toBe(200);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>)['X-RSV-Enrollment-Only']).toBe('true');
    expectCleared(response);
  });

  it('does not let another token exhaust the legitimate enrollment limit', async () => {
    reply({ success: false, error: 'invalid' }, 401);
    const forged = `${enrollment}-forged`;
    for (let i = 0; i < 21; i++) await call('setup', { cookie: forged });
    expect((await call('setup', { cookie: forged })).status).toBe(429);

    reply({ success: true, data: { qr_code: qr } });
    const legitimate = await call('setup');
    expect(legitimate.status).toBe(200);
  });

  it('clears both session and enrollment cookies on logout', async () => {
    const { POST: logout } = require('@/app/api/admin/auth/logout/route') as { POST: () => Promise<Response> };
    const response = await logout();
    expect(response.status).toBe(200);
    expectCleared(response);
    expect(setCookies(response).find((item) => item.startsWith('admin_token='))).toMatch(/Max-Age=0/i);
    await safeBody(response);
  });

  it('clears the enrollment cookie after a successful MFA login', async () => {
    reply({ success: true, data: { user: { id: 42, role: 'admin' }, access_token: access, refresh_token: refresh } });
    const { POST: verifyLogin } = require('@/app/api/admin/auth/2fa/route') as { POST: Handler };
    const response = await verifyLogin(
      new NextRequest('http://localhost:3000/api/admin/auth/2fa', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ temp_token: 'synthetic-challenge', code: '123456' }),
      }),
    );
    expect(response.status).toBe(200);
    expectCleared(response);
    expect(cookieValue(response, 'admin_token')).toBeTruthy();
  });
});
