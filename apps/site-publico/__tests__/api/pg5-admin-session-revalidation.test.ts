/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';
import type { Pool } from 'pg';
import { verifyAdminApiRequest } from '@/lib/admin-api-auth';
import { GET as session } from '@/app/api/admin/auth/session/route';

const mockQuery = jest.fn();

jest.unmock('@/lib/db');

jest.mock('jose', () => require('../helpers/real-jose.cjs').loadRealJose());

jest.mock('@/lib/admin-token', () => ({
  ...jest.requireActual('@/lib/admin-token'),
  verifyAdminToken: async (value: string | undefined | null) => {
    if (!value) return null;
    const payload = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    if (payload.role !== 'admin' && payload.role !== 'manager') return null;
    return payload;
  },
}));

const secret = 'synthetic-admin-session-secret-for-tests';

type DbUser = {
  role: string;
  is_active: boolean | null;
  status: string | null;
};

async function token(sub: string, role: string) {
  const session_origin = sub === 'emergency_admin' ? 'emergency_admin' : 'database';
  return Buffer.from(JSON.stringify({ sub, role, email: 'person@example.test', session_origin })).toString('base64url');
}

function request(value: string, bearer = false) {
  const headers: Record<string, string> = bearer
    ? { authorization: `Bearer ${value}` }
    : { cookie: `admin_token=${value}` };
  return new NextRequest('http://localhost/api/admin/auth/session', { headers });
}

describe('existing administrative sessions', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.ADMIN_JWT_SECRET = secret;
    process.env.ADMIN_LOGIN_PASSWORD = 'synthetic-password';
    mockQuery.mockReset();
    const db = require('@/lib/db') as typeof import('@/lib/db');
    const pool: Pick<Pool, 'query'> = {
      query: (async (sql: string, params: unknown[]) => {
        const rows: DbUser[] = await mockQuery(sql, params);
        return {
          rows: rows.map((row) => ({
            ...row,
            id: params[0],
            has_status: row.status != null,
            has_is_active: true,
          })),
        };
      }) as Pool['query'],
    };
    db.__setMockPool(pool as Pool);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
  });

  async function expectAccess(value: string, allowed: boolean) {
    const api = await verifyAdminApiRequest(request(value));
    const bearer = await verifyAdminApiRequest(request(value, true));
    const response = await session(request(value));
    expect(Boolean(api)).toBe(allowed);
    expect(Boolean(bearer)).toBe(allowed);
    expect(response.status).toBe(allowed ? 200 : 401);
  }

  it.each(['admin', 'manager'])('preserves an active %s session', async (role) => {
    mockQuery.mockResolvedValue([{ role, is_active: true, status: null }]);
    await expectAccess(await token('42', role), true);
    expect(mockQuery.mock.calls[0][1]).toEqual([42]);
  });

  it.each<[string, DbUser[]]>([
    ['regular user', [{ role: 'user', is_active: true, status: null }]],
    ['customer', [{ role: 'customer', is_active: true, status: null }]],
    ['disabled user', [{ role: 'admin', is_active: false, status: null }]],
    ['inactive status', [{ role: 'admin', is_active: true, status: 'suspended' }]],
    ['changed role', [{ role: 'manager', is_active: true, status: null }]],
    ['deleted user', []],
  ])('denies an existing admin cookie for %s', async (_name, rows) => {
    mockQuery.mockResolvedValue(rows);
    await expectAccess(await token('42', 'admin'), false);
  });

  it('denies access when the database is unavailable', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    mockQuery.mockRejectedValue(new Error('database unavailable'));
    await expectAccess(await token('42', 'admin'), false);
    expect(log).toHaveBeenCalled();
  });

  it('preserves the configured administrative account without a database lookup', async () => {
    await expectAccess(await token('emergency_admin', 'admin'), true);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('denies the configured account when its password is no longer configured', async () => {
    delete process.env.ADMIN_LOGIN_PASSWORD;
    await expectAccess(await token('emergency_admin', 'admin'), false);
  });

  it.each(['', 'unknown', '0', '-1', '42abc'])('denies an invalid subject: %p', async (sub) => {
    await expectAccess(await token(sub, 'admin'), false);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('denies a configured account with a manager role', async () => {
    await expectAccess(await token('emergency_admin', 'manager'), false);
  });
});
