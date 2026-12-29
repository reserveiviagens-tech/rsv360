/**
 * @jest-environment node
 */
import { createHmac } from 'crypto';
import { NextRequest } from 'next/server';
import type { Pool } from 'pg';
import { POST as login, clearAdminLoginRateLimitStoreForTests } from '@/app/api/admin/auth/login/route';
import { POST as verifyTwoFactor } from '@/app/api/admin/auth/2fa/route';
import { GET as session } from '@/app/api/admin/auth/session/route';
import { POST as changePassword } from '@/app/api/admin/auth/change-password/route';
import { GET as websiteItems } from '@/app/api/admin/website/content/[type]/items/route';
import { GET as cmsAmenities } from '@/app/api/admin/cms/amenidades/route';
import * as cmsContent from '@/app/api/admin/cms/content/route';
import * as cmsItem from '@/app/api/admin/cms/content/[id]/route';
import { POST as cmsUpload } from '@/app/api/admin/cms/upload/route';
import { middleware } from '@/middleware';
import { verifyAdminApiRequest } from '@/lib/admin-api-auth';
import { mintBackendStaffToken } from '@/lib/cms-bff';
import { signAdminToken, verifyAdminToken, type AdminTokenPayload } from '@/lib/admin-token';

jest.mock('jose', () => require('../helpers/real-jose.cjs').loadRealJose());
jest.unmock('@/lib/db');

const secret = 'synthetic-admin-session-secret-for-tests';
const backendSecret = 'synthetic-backend-session-secret-for-tests';

type RecordData = Record<string, unknown>;
let users: RecordData[] = [];
let dbUnavailable = false;
let sequence = 0;
let upstreamUser: RecordData = {};

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

function sign(
  claims: RecordData,
  options: { key?: string; alg?: string; exp?: number | null } = {},
): string {
  const now = Math.floor(Date.now() / 1000);
  const alg = options.alg ?? 'HS256';
  const payload: RecordData = { iat: now, ...claims };
  if (options.exp !== null) payload.exp = options.exp ?? now + 3600;
  const input = `${encode({ alg, typ: 'JWT' })}.${encode(payload)}`;
  if (alg === 'none') return `${input}.`;
  const digest = alg === 'HS512' ? 'sha512' : 'sha256';
  const signature = createHmac(digest, options.key ?? secret).update(input).digest('base64url');
  return `${input}.${signature}`;
}

function decode(token: string): RecordData {
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
}

function dbClaims(extra: RecordData = {}): RecordData {
  return {
    sub: '42',
    role: 'admin',
    email: 'person@example.test',
    session_origin: 'database',
    ...extra,
  };
}

function emergencyClaims(extra: RecordData = {}): RecordData {
  return {
    sub: 'emergency_admin',
    role: 'admin',
    email: 'special@example.test',
    session_origin: 'emergency_admin',
    ...extra,
  };
}

function without(claims: RecordData, key: string): RecordData {
  const copy = { ...claims };
  delete copy[key];
  return copy;
}

function request(path: string, token?: string, init: { method?: string; bearer?: boolean; body?: unknown } = {}) {
  const headers: Record<string, string> = {};
  if (token) {
    if (init.bearer) headers.authorization = `Bearer ${token}`;
    else headers.cookie = `admin_token=${token}`;
  }
  let body: string | undefined;
  if (init.body !== undefined) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(init.body);
  }
  return new NextRequest(`http://localhost${path}`, {
    method: init.method ?? 'GET',
    headers,
    body,
  });
}

const passwordBody = {
  current_password: 'synthetic-current',
  new_password: 'synthetic-new-password',
  totp_code: '123456',
};

const fetchMock = jest.fn();

async function issue(endpoint: 'login' | '2fa', extra: RecordData = {}) {
  sequence += 1;
  const body =
    endpoint === 'login'
      ? { email: 'person@example.test', password: 'synthetic-password', ...extra }
      : { temp_token: 'synthetic-temp', code: '123456', ...extra };
  const req = new NextRequest(`http://localhost/api/admin/auth/${endpoint}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': `192.0.2.${sequence % 250}`,
    },
    body: JSON.stringify(body),
  });
  return endpoint === 'login' ? login(req) : verifyTwoFactor(req);
}

async function specialLogin() {
  process.env.AUTH_MFA_ENFORCE = 'false';
  try {
    return await issue('login');
  } finally {
    process.env.AUTH_MFA_ENFORCE = 'true';
  }
}

async function consume(token: string) {
  const adminPage = await middleware(request('/admin', token));
  const userPage = await middleware(request('/perfil', token));
  const cookieApi = await websiteItems(request('/api/admin/website/content/hotels/items', token), {
    params: Promise.resolve({ type: 'invalid-type' }),
  });
  const bearerApi = await websiteItems(
    request('/api/admin/website/content/hotels/items', token, { bearer: true }),
    { params: Promise.resolve({ type: 'invalid-type' }) },
  );
  const sessionResponse = await session(request('/api/admin/auth/session', token));
  const cms = await cmsAmenities(request('/api/admin/cms/amenidades', token));
  const password = await changePassword(
    request('/api/admin/auth/change-password', token, { method: 'POST', body: passwordBody }),
  );
  return {
    adminPage: adminPage.headers.get('x-middleware-next') === '1',
    userPage: userPage.headers.get('x-middleware-next') === '1',
    cookieApi: cookieApi.status === 400,
    bearerApi: bearerApi.status === 400,
    session: sessionResponse.status === 200,
    cms: cms.status === 200,
    password: password.status === 200,
  };
}

function expected(database: boolean, emergency = false) {
  return {
    adminPage: database || emergency,
    userPage: database || emergency,
    cookieApi: database || emergency,
    bearerApi: database || emergency,
    session: database || emergency,
    cms: database,
    password: database,
  };
}

describe('signed administrative session origin', () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env.ADMIN_JWT_SECRET = secret;
    process.env.JWT_SECRET = backendSecret;
    process.env.ADMIN_LOGIN_PASSWORD = 'synthetic-password';
    process.env.ADMIN_LOGIN_EMAIL = 'special@example.test';
    process.env.AUTH_MFA_ENFORCE = 'true';
    process.env.AUTH_LOGIN_PROTECTION_ENABLED = 'false';
    clearAdminLoginRateLimitStoreForTests();
    dbUnavailable = false;
    users = [
      { id: 1, role: 'admin', is_active: true, email: 'person@example.test' },
      { id: 42, role: 'admin', is_active: true, email: 'person@example.test' },
      { id: 2147483647, role: 'admin', is_active: true, email: 'person@example.test' },
    ];
    upstreamUser = { id: 42, role: 'admin', email: 'person@example.test' };
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).includes('/api/v1/auth/login') || String(url).includes('/api/v1/auth/2fa/verify')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { user: upstreamUser } }),
        };
      }
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const pool = {
      query: async (sql: string, params: unknown[]) => {
        if (dbUnavailable) throw new Error('synthetic database failure');
        if (!/FROM users/i.test(sql)) return { rows: [] };
        const user = users.find((item) => String(item.id) === String(params[0]));
        if (!user) return { rows: [] };
        return {
          rows: [
            {
              id: user.id,
              role: user.role,
              has_status: Object.prototype.hasOwnProperty.call(user, 'status'),
              has_is_active: Object.prototype.hasOwnProperty.call(user, 'is_active'),
              status: user.status ?? null,
              is_active: user.is_active ?? null,
              email: user.email ?? null,
            },
          ],
        };
      },
    };
    const db = require('@/lib/db') as typeof import('@/lib/db');
    db.__setMockPool(pool as unknown as Pool);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  describe.each(['admin', 'manager'] as const)('database %s', (role) => {
    it.each([1, 42, 2147483647])('accepts persisted user %s in every consumer', async (id) => {
      users.forEach((user) => {
        user.role = role;
      });
      expect(await consume(sign(dbClaims({ sub: String(id), role })))).toEqual(expected(true));
    });
  });

  const invalidSubjects: unknown[] = [
    undefined, null, '', '0', '0', '-1', '1.5', '2147483648', '042', '+42', ' 42', '42 ',
    '4e1', 'admin', 'emergency_admin', 42, true, [], {},
  ];

  it.each(invalidSubjects.map((value, index) => [index, value]))(
    'denies invalid database subject #%s (%p) in every consumer',
    async (_index, sub) => {
      const claims = sub === undefined ? without(dbClaims(), 'sub') : dbClaims({ sub });
      expect(await consume(sign(claims))).toEqual(expected(false));
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  const denied: Array<[string, RecordData]> = [
    ['database user role', dbClaims({ role: 'user' })],
    ['database customer role', dbClaims({ role: 'customer' })],
    ['emergency numeric subject', emergencyClaims({ sub: '42' })],
    ['emergency legacy subject', emergencyClaims({ sub: 'admin' })],
    ['emergency missing subject', without(emergencyClaims(), 'sub')],
    ['emergency manager', emergencyClaims({ role: 'manager' })],
    ['emergency user', emergencyClaims({ role: 'user' })],
    ['unknown origin', dbClaims({ origin: 'x', session_origin: 'unknown' })],
    ['null origin', dbClaims({ session_origin: null })],
    ['array origin', dbClaims({ session_origin: ['database'] })],
    ['legacy database', without(dbClaims(), 'session_origin')],
    ['legacy emergency', { sub: 'admin', role: 'admin' }],
    ['legacy new emergency subject', without(emergencyClaims(), 'session_origin')],
  ];

  it.each(denied)('denies %s in every consumer', async (_name, claims) => {
    expect(await consume(sign(claims))).toEqual(expected(false));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('denies tampered, expired, unsigned and incorrectly signed tokens in every consumer', async () => {
    const original = sign(dbClaims());
    const parts = original.split('.');
    const tampered = [parts[0], encode({ ...decode(original), ...emergencyClaims() }), parts[2]].join('.');
    const now = Math.floor(Date.now() / 1000);
    const tokens = [
      tampered,
      sign(dbClaims(), { exp: now - 10 }),
      sign(emergencyClaims(), { exp: now - 10 }),
      sign(dbClaims(), { exp: null }),
      sign(dbClaims(), { key: 'another-synthetic-secret-for-tests' }),
      sign(dbClaims(), { alg: 'none' }),
      sign(dbClaims(), { alg: 'HS512' }),
    ];
    for (const token of tokens) {
      expect(await consume(token)).toEqual(expected(false));
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('denies a token issued by the application after its expiration', async () => {
    const token = await signAdminToken({
      sub: '42',
      role: 'admin',
      session_origin: 'database',
    } as AdminTokenPayload);
    const payload = decode(token);
    expect(JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString())).toMatchObject({ alg: 'HS256' });
    expect(Number(payload.exp) - Number(payload.iat)).toBe(12 * 60 * 60);
    expect(await verifyAdminToken(token)).toMatchObject({ sub: '42', session_origin: 'database' });

    // Wait for a correctly signed token to expire in real time.
    const exp = Math.floor(Date.now() / 1000) + 2;
    const shortLived = sign(dbClaims(), { exp });
    expect(await verifyAdminToken(shortLived)).not.toBeNull();
    while (Date.now() < (exp + 0.1) * 1000) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    expect(await verifyAdminToken(shortLived)).toBeNull();
    expect(await consume(shortLived)).toEqual(expected(false));
  });

  it.each<[string, () => void]>([
    ['disabled', () => { users[1].is_active = false; }],
    ['removed', () => { users.splice(1, 1); }],
    ['changed role', () => { users[1].role = 'manager'; }],
    ['database unavailable', () => { dbUnavailable = true; }],
  ])('denies an issued session when the user is %s', async (_name, change) => {
    const response = await issue('login');
    const token = response.cookies.get('admin_token')?.value;
    expect(token).toBeDefined();
    change();
    fetchMock.mockClear();
    const result = await consume(token as string);
    expect(result).toEqual({ ...expected(false), adminPage: true, userPage: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('preserves origin in the API authorization context', async () => {
    expect(await verifyAdminApiRequest(request('/api/admin', sign(dbClaims())))).toMatchObject({
      sub: '42',
      session_origin: 'database',
    });
    expect(
      await verifyAdminApiRequest(request('/api/admin', sign(emergencyClaims()), { bearer: true })),
    ).toMatchObject({ sub: 'emergency_admin', session_origin: 'emergency_admin' });
  });

  it('accepts the configured emergency session only outside CMS and password change', async () => {
    const response = await specialLogin();
    expect(response.status).toBe(200);
    const token = response.cookies.get('admin_token')?.value as string;
    expect(decode(token)).toMatchObject({
      sub: 'emergency_admin',
      role: 'admin',
      session_origin: 'emergency_admin',
    });
    expect(await consume(token)).toEqual(expected(false, true));

    delete process.env.ADMIN_LOGIN_PASSWORD;
    expect(await verifyAdminApiRequest(request('/api/admin', token))).toBeNull();
    expect((await session(request('/api/admin/auth/session', token))).status).toBe(401);
  });

  describe.each(['login', '2fa'] as const)('%s issuance', (endpoint) => {
    it.each([42, '42'])('issues a database session for persisted id %p', async (id) => {
      upstreamUser = { id, role: 'admin', email: 'person@example.test' };
      const response = await issue(endpoint, {
        id: 1,
        sub: 'emergency_admin',
        role: 'admin',
        session_origin: 'emergency_admin',
      });
      expect(response.status).toBe(200);
      const token = response.cookies.get('admin_token')?.value as string;
      expect(decode(token)).toMatchObject({
        sub: '42',
        role: 'admin',
        email: 'person@example.test',
        session_origin: 'database',
      });
      expect(await verifyAdminToken(token)).not.toBeNull();
    });

    const invalidIds: unknown[] = [
      undefined, null, '', 0, '0', -1, '-1', 1.5, '1.5', 2147483648, '2147483648',
      '042', '+42', ' 42', '4e1', 'admin', 'emergency_admin', true, [], {},
      123456789012345, 99,
    ];

    it.each(
      ['admin', 'manager'].flatMap((role) => invalidIds.map((id) => [role, id] as const)),
    )('denies %s with invalid or missing persisted id %p', async (role, id) => {
      upstreamUser = { role, email: 'person@example.test' };
      if (id !== undefined) upstreamUser.id = id;
      const response = await issue(endpoint);
      expect(response.status).toBe(403);
      expect(response.cookies.get('admin_token')).toBeUndefined();
    });

    it.each(['user', 'customer'])('denies role %s', async (role) => {
      upstreamUser = { id: 42, role, email: 'person@example.test' };
      const response = await issue(endpoint);
      expect(response.status).toBe(403);
      expect(response.cookies.get('admin_token')).toBeUndefined();
    });

    it('denies issuance when the database is unavailable', async () => {
      dbUnavailable = true;
      const response = await issue(endpoint);
      expect(response.status).toBe(403);
      expect(response.cookies.get('admin_token')).toBeUndefined();
    });

    it.each([undefined, null, '', '   ', 123])('omits missing email %p and denies password change', async (email) => {
      upstreamUser = { id: 42, role: 'admin' };
      if (email !== undefined) upstreamUser.email = email;
      users[1].email = null;
      const response = await issue(endpoint);
      expect(response.status).toBe(200);
      const token = response.cookies.get('admin_token')?.value as string;
      expect(decode(token)).not.toHaveProperty('email');

      fetchMock.mockClear();
      const changed = await changePassword(
        request('/api/admin/auth/change-password', token, {
          method: 'POST',
          body: { ...passwordBody, email: 'special@example.test' },
        }),
      );
      expect(changed.status).toBe(401);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  const states: Array<[string, RecordData, boolean]> = [
    ['active flag', { is_active: true }, true],
    ['legacy active status', { status: 'active' }, true],
    ['both active', { status: 'active', is_active: true }, true],
    ['no activity columns', {}, false],
    ['null flag', { is_active: null }, false],
    ['null status', { status: null }, false],
    ['both null', { status: null, is_active: null }, false],
    ['inactive flag', { is_active: false }, false],
    ['unknown status', { status: 'unknown' }, false],
    ['suspended', { status: 'suspended' }, false],
    ['invalid flag type', { is_active: 'true' }, false],
    ['active status and inactive flag', { status: 'active', is_active: false }, false],
    ['inactive status and active flag', { status: 'inactive', is_active: true }, false],
    ['active status and null flag', { status: 'active', is_active: null }, false],
    ['null status and active flag', { status: null, is_active: true }, false],
  ];

  it.each(states)('requires explicit activity: %s', async (_name, state, allowed) => {
    users = [{ id: 42, role: 'admin', email: 'person@example.test', ...state }];
    for (const endpoint of ['login', '2fa'] as const) {
      const response = await issue(endpoint);
      expect(response.status).toBe(allowed ? 200 : 403);
      expect(Boolean(response.cookies.get('admin_token'))).toBe(allowed);
    }
    const token = sign(dbClaims());
    expect((await session(request('/api/admin/auth/session', token))).status).toBe(allowed ? 200 : 401);
  });

  it('denies emergency and invalid identities on every CMS route', async () => {
    const tokens = [
      { token: sign(emergencyClaims()), status: 403 },
      { token: sign(dbClaims({ sub: 'admin' })), status: 401 },
      { token: sign(without(dbClaims(), 'session_origin')), status: 401 },
    ];
    for (const { token, status } of tokens) {
      const form = new FormData();
      form.append('file', 'synthetic');
      const responses = [
        await cmsAmenities(request('/api/admin/cms/amenidades', token)),
        await cmsContent.GET(request('/api/admin/cms/content', token)),
        await cmsContent.POST(request('/api/admin/cms/content', token, { method: 'POST', body: {} })),
        await cmsItem.PUT(request('/api/admin/cms/content/1', token, { method: 'PUT', body: {} }), {
          params: Promise.resolve({ id: '1' }),
        }),
        await cmsItem.DELETE(request('/api/admin/cms/content/1', token, { method: 'DELETE' }), {
          params: Promise.resolve({ id: '1' }),
        }),
        await cmsUpload(
          new NextRequest('http://localhost/api/admin/cms/upload', {
            method: 'POST',
            headers: { cookie: `admin_token=${token}` },
            body: form,
          }),
        ),
      ];
      expect(responses.map((response) => response.status)).toEqual(Array(6).fill(status));
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never converts an emergency or invalid identity into a backend user', async () => {
    const mint = mintBackendStaffToken as (admin: RecordData) => Promise<string>;
    for (const admin of [
      emergencyClaims(),
      emergencyClaims({ sub: '42' }),
      dbClaims({ sub: 'admin' }),
      dbClaims({ sub: '' }),
      dbClaims({ sub: '0' }),
      dbClaims({ sub: '042' }),
      dbClaims({ role: 'user' }),
      { sub: '42', role: 'admin' },
    ]) {
      await expect(mint(admin)).rejects.toThrow();
    }
    const valid = await mint(dbClaims());
    expect(decode(valid)).toMatchObject({ userId: 42, role: 'admin', session_origin: 'database' });
  });

  it('binds password change to the current user and email', async () => {
    const token = sign(dbClaims({ email: ' PERSON@example.test ' }));
    const ok = await changePassword(
      request('/api/admin/auth/change-password', token, {
        method: 'POST',
        body: { ...passwordBody, email: 'special@example.test', expected_user_id: 1 },
      }),
    );
    expect(ok.status).toBe(200);
    const sent = JSON.parse(String(fetchMock.mock.calls[0][1].body));
    expect(sent).toMatchObject({ email: 'person@example.test', expected_user_id: 42 });

    fetchMock.mockClear();
    users[1].email = 'changed@example.test';
    users[0].email = 'person@example.test';
    const deniedChange = await changePassword(
      request('/api/admin/auth/change-password', token, { method: 'POST', body: passwordBody }),
    );
    expect(deniedChange.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses to sign inconsistent identities', async () => {
    for (const claims of [
      without(dbClaims(), 'session_origin'),
      dbClaims({ sub: 'admin' }),
      emergencyClaims({ role: 'manager' }),
      dbClaims({ role: 'user' }),
    ]) {
      await expect(signAdminToken(claims as unknown as AdminTokenPayload)).rejects.toThrow();
    }
  });
});
