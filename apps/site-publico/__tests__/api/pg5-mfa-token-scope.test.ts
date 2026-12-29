/**
 * @jest-environment node
 */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import ts from 'typescript';
import { NextRequest } from 'next/server';

jest.mock('jsonwebtoken', () => jest.requireActual('jsonwebtoken'));
jest.unmock('@/lib/db');
jest.mock('@/lib/recommendation-engine', () => ({ getPersonalizedProducts: jest.fn(async () => []) }));
jest.mock('@/lib/onboarding-plan-generator', () => ({ generateMockPlan: jest.fn() }));
jest.mock('@/lib/onboarding-plan-openai', () => ({ generateOnboardingPlanViaLlm: jest.fn() }));

const jwt = jest.requireActual('jsonwebtoken') as typeof import('jsonwebtoken');
const secret = 'synthetic-mfa-scope-secret-for-tests';
const db = { queryDatabase: jest.fn() };
const originalSecret = process.env.JWT_SECRET;
const user = { id: 42, email: 'person@example.test', name: 'Test', role: 'admin', status: 'active', is_active: true };

function token(enrollment: boolean) {
  return jwt.sign(
    {
      userId: 42,
      email: user.email,
      role: 'admin',
      ...(enrollment ? { purpose: 'mfa_enrollment' } : {}),
    },
    secret,
    { algorithm: 'HS256', expiresIn: 300 },
  );
}

function request(method: string, value: string) {
  return new NextRequest('http://localhost:3000/api/test', {
    method,
    headers: { authorization: `Bearer ${value}`, 'content-type': 'application/json' },
    ...(method === 'GET' ? {} : { body: JSON.stringify({ event_type: 'test', event_name: 'test' }) }),
  });
}

beforeEach(() => {
  process.env.JWT_SECRET = secret;
  db.queryDatabase.mockReset();
  db.queryDatabase.mockImplementation(async () => ({ rows: [{ ...user }], rowCount: 1 }));
  const database = require('@/lib/db') as typeof import('@/lib/db');
  database.__setMockPool({ query: db.queryDatabase } as unknown as import('pg').Pool);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

afterAll(() => {
  if (originalSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalSecret;
});

describe('MFA enrollment tokens in site authentication', () => {
  it('rejects enrollment tokens in api-auth and accepts normal access tokens', async () => {
    const { verifyToken } = require('@/lib/api-auth') as typeof import('@/lib/api-auth');
    await expect(verifyToken(token(true))).rejects.toThrow('Invalid token');
    expect(db.queryDatabase).not.toHaveBeenCalled();
    await expect(verifyToken(token(false))).resolves.toMatchObject({ id: 42 });
  });

  it('rejects enrollment tokens in advanced-auth and accepts normal access tokens', async () => {
    const { advancedAuthMiddleware } = require('@/lib/advanced-auth') as typeof import('@/lib/advanced-auth');
    const denied = await advancedAuthMiddleware(request('GET', token(true)));
    expect(denied.user).toBeNull();
    expect(denied.error).toBeTruthy();
    expect(db.queryDatabase).not.toHaveBeenCalled();
    const allowed = await advancedAuthMiddleware(request('GET', token(false)));
    expect(allowed.user).toMatchObject({ id: 42 });
  });

  it.each([
    ['users/profile', 'GET'],
    ['users/profile', 'PUT'],
    ['users/profile/upload', 'POST'],
    ['messages', 'GET'],
    ['messages', 'POST'],
    ['onboarding', 'GET'],
    ['onboarding', 'POST'],
    ['onboarding/generate-plan', 'POST'],
    ['analytics/stats', 'GET'],
    ['reviews', 'POST'],
  ])('rejects enrollment tokens in %s %s before accessing data', async (route, method) => {
    const handlers = require(`@/app/api/${route}/route`) as Record<string, (req: NextRequest) => Promise<Response>>;
    const denied = await handlers[method](request(method, token(true)));
    expect(denied.status).toBe(401);
    expect(db.queryDatabase).not.toHaveBeenCalled();

    const allowed = await handlers[method](request(method, token(false)));
    expect(allowed.status).not.toBe(401);
  });

  it('does not associate analytics events with an enrollment token', async () => {
    const { POST } = require('@/app/api/analytics/track/route') as typeof import('@/app/api/analytics/track/route');
    expect((await POST(request('POST', token(true)))).status).toBe(200);
    expect(db.queryDatabase.mock.calls[0][1][0]).toBeNull();
    db.queryDatabase.mockClear();
    expect((await POST(request('POST', token(false)))).status).toBe(200);
    expect(db.queryDatabase.mock.calls[0][1][0]).toBe(42);
  });

  it('does not personalize recommendations with an enrollment token', async () => {
    const { GET } = require('@/app/api/recommendations/personalized/route') as typeof import('@/app/api/recommendations/personalized/route');
    await GET(request('GET', token(true)));
    expect(db.queryDatabase.mock.calls.some(([sql]) => String(sql).includes('customer_preferences'))).toBe(false);
    db.queryDatabase.mockClear();
    await GET(request('GET', token(false)));
    expect(db.queryDatabase.mock.calls.some(([sql]) => String(sql).includes('customer_preferences'))).toBe(true);
  });
});

/** PR-4 — site-publico auxiliary servers only; turismo stubs tracked in PR-5. */
const auxiliarySitePublico = [
  'apps/site-publico/server/websocket-server.ts',
  'apps/site-publico/server/websocket-server-complete.js',
  'apps/site-publico/scripts/setup-websocket-server.js',
  'apps/site-publico/scripts/setup-websocket-standalone.js',
];

const auxiliaryTurismoPr5 = [
  'apps/turismo/server/server-file-gateway.ts',
  'apps/turismo/server/server-file-auth.ts',
  'apps/turismo/server/server-5.js',
  'apps/turismo/server/server-6.js',
  'apps/turismo/server/server-7.js',
  'apps/turismo/server/server-8.js',
  'apps/turismo/server/server-9.js',
];

type Handler = (...args: unknown[]) => unknown;

// Extract the actual middleware without starting auxiliary servers.
function loadMiddleware(file: string): Handler {
  const full = path.resolve(__dirname, '../../../..', file);
  const source = ts.createSourceFile(full, fs.readFileSync(full, 'utf8'), ts.ScriptTarget.Latest, true);
  let found: ts.Node | undefined;
  const visit = (node: ts.Node) => {
    if (
      !found &&
      ts.isCallExpression(node) &&
      node.expression.getText(source) === 'jwt.verify' &&
      node.arguments[0]?.getText(source).startsWith('token')
    ) {
      let parent: ts.Node | undefined = node.parent;
      while (parent && !ts.isArrowFunction(parent) && !ts.isFunctionExpression(parent) && !ts.isFunctionDeclaration(parent)) {
        parent = parent.parent;
      }
      found = parent;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (!found) throw new Error(`Authentication middleware not found in ${file}`);
  const code = ts.transpileModule(`(${found.getText(source)})`, {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
  }).outputText;
  return vm.runInNewContext(code, {
    jwt,
    assertNotMfaEnrollmentToken: (payload: { purpose?: string }) => {
      if (payload?.purpose === 'mfa_enrollment') throw new Error('Invalid token');
    },
    JWT_SECRET: secret,
    JWT_HS256_VERIFY_OPTIONS: { algorithms: ['HS256'] },
    getJwtSecret: () => secret,
    queryDatabase: async () => [{ ...user }],
    pool: { query: async () => ({ rows: [{ ...user }] }) },
    console: { error: () => undefined, warn: () => undefined, log: () => undefined },
    logger: { error: () => undefined },
    Error,
  }) as Handler;
}

describe('MFA enrollment tokens in site-publico auxiliary servers', () => {
  it.each(auxiliarySitePublico)('%s rejects enrollment tokens and accepts normal access tokens', async (file) => {
    const middleware = loadMiddleware(file);
    async function run(value: string): Promise<boolean> {
      return new Promise((resolve) => {
        const input = {
          headers: { authorization: `Bearer ${value}` },
          handshake: { auth: { token: value }, query: {}, headers: {} },
        };
        const response = {
          status: () => response,
          json: () => {
            resolve(false);
            return response;
          },
        };
        const next = (error?: unknown) => resolve(!error);
        if (file.includes('websocket')) void middleware(input, next);
        else void middleware(input, response, next);
      });
    }
    expect(await run(token(true))).toBe(false);
    expect(await run(token(false))).toBe(true);
  });
});

describe.skip('MFA enrollment tokens in turismo auxiliary servers (PR-5)', () => {
  it.each(auxiliaryTurismoPr5)('%s rejects enrollment tokens and accepts normal access tokens', async (file) => {
    const middleware = loadMiddleware(file);
    async function run(value: string): Promise<boolean> {
      return new Promise((resolve) => {
        const input = {
          headers: { authorization: `Bearer ${value}` },
          handshake: { auth: { token: value }, query: {}, headers: {} },
        };
        const response = {
          status: () => response,
          json: () => {
            resolve(false);
            return response;
          },
        };
        const next = (error?: unknown) => resolve(!error);
        void middleware(input, response, next);
      });
    }
    expect(await run(token(true))).toBe(false);
    expect(await run(token(false))).toBe(true);
  });
});
