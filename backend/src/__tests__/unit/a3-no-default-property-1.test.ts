/**
 * A3 — no silent propertyId=1 (middleware + notification HTTP surface).
 *
 * WHAT IS REAL: createTenantMiddleware + PropertyRepository memory ACL;
 * notification routers + property-scope helper.
 * WHAT IS SUBSTITUTED: authenticateJwt (inject req.user); notification.repository
 * and dispatch (jest mock) so no DB/providers.
 * No DATABASE_URL / MULTI_PROPERTY_USE_DB / DDL.
 */
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import express from 'express';
import request from 'supertest';

import { PropertyRepository } from '../../../../server/modules/multi-property/db/property.repository';
import { createTenantMiddleware } from '../../../../server/modules/multi-property/middleware/tenant.middleware';

const MEMBER_USER = 42;
const STRANGER_USER = 7;

const MIDDLEWARE_SRC = join(
  __dirname,
  '../../../../server/modules/multi-property/middleware/tenant.middleware.ts',
);
const TENANT_SERVICE = join(
  __dirname,
  '../../../../server/modules/multi-property/services/tenant.service.ts',
);
const ROUTES_SRC = join(__dirname, '../../../../server/modules/notifications/routes.js');
const MANAGEMENT_SRC = join(
  __dirname,
  '../../../../server/modules/notifications/management-routes.js',
);
const DISPATCH_SRC = join(
  __dirname,
  '../../../../server/modules/notifications/notification-dispatch.service.js',
);
const HOOKS_SRC = join(
  __dirname,
  '../../../../server/modules/notifications/notification-hooks.js',
);

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

describe('A3 — tenant middleware never defaults to property 1 (real repo)', () => {
  let repo: PropertyRepository;

  beforeEach(() => {
    delete process.env.MULTI_PROPERTY_USE_DB;
    delete process.env.DATABASE_URL;
    repo = new PropertyRepository();
    repo.resetMemoryFallbackForTests();
  });

  function buildApp(identity?: { id: number }) {
    const app = express();
    app.use((req, _res, next) => {
      if (identity) (req as { user?: { id: number } }).user = identity;
      next();
    });
    app.use(createTenantMiddleware(repo));
    app.get('/probe', (req, res) => {
      const scoped = (req as { propertyId?: number }).propertyId;
      res.json({ propertyId: scoped ?? null, hasPropertyId: scoped !== undefined });
    });
    app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      res.status(500).json({ error: 'INTERNAL_ERROR' });
    });
    return app;
  }

  it('identidade sem properties ligadas → propertyId ausente (nunca 1)', async () => {
    const res = await request(buildApp({ id: STRANGER_USER })).get('/probe');
    expect(res.status).toBe(200);
    expect(res.body.hasPropertyId).toBe(false);
    expect(res.body.propertyId).toBeNull();
    expect(res.body.propertyId).not.toBe(1);
  });

  it('sem identidade e sem claim → propertyId ausente (nunca 1)', async () => {
    const res = await request(buildApp()).get('/probe');
    expect(res.status).toBe(200);
    expect(res.body.hasPropertyId).toBe(false);
  });

  it('erro do repositório → 500, nunca property 1', async () => {
    jest.spyOn(repo, 'getDefaultPropertyForUser').mockRejectedValue(new Error('db down'));
    const res = await request(buildApp({ id: MEMBER_USER })).get('/probe');
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toMatch(/"propertyId":\s*1/);
  });
});

describe('A3 — static no-default-1', () => {
  it('tenant.service.ts fail-open resolver permanece ausente', () => {
    expect(existsSync(TENANT_SERVICE)).toBe(false);
  });

  it('middleware catch propaga erro e não atribui 1', () => {
    const code = stripComments(readFileSync(MIDDLEWARE_SRC, 'utf8'));
    expect(code).toMatch(/next\(error\)/);
    expect(code).not.toMatch(/req\.propertyId\s*=\s*1\b/);
    expect(readFileSync(MIDDLEWARE_SRC, 'utf8')).toMatch(/\bA3\b/);
  });

  it('rotas HTTP de notifications não reintroduzem || 1', () => {
    const routes = stripComments(readFileSync(ROUTES_SRC, 'utf8'));
    const management = stripComments(readFileSync(MANAGEMENT_SRC, 'utf8'));
    expect(routes).not.toMatch(/\|\|\s*1\b/);
    expect(routes).not.toMatch(/\|\|\s*['"]1['"]/);
    expect(management).not.toMatch(/\|\|\s*1\b/);
    expect(routes).toMatch(/requireRequestPropertyScope|propertyIdFromReq/);
    const dispatch = stripComments(readFileSync(DISPATCH_SRC, 'utf8'));
    const hooks = stripComments(readFileSync(HOOKS_SRC, 'utf8'));
    expect(dispatch).not.toMatch(/propertyId \|\| 1/);
    expect(dispatch).not.toMatch(/input\.propertyId \|\| 1/);
    expect(hooks).not.toMatch(/\|\|\s*1\b/);
  });
});

jest.mock('../../../../server/middleware/auth.middleware', () => ({
  authenticateJwt: (req: { user?: unknown }, res: { status: (n: number) => { json: (b: unknown) => void } }, next: () => void) => {
    if (!req.user) {
      res.status(401).json({ success: false, error: 'UNAUTHENTICATED' });
      return;
    }
    next();
  },
  requireRole: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));

const listOpsFeed = jest.fn();
const getTenantConfig = jest.fn();
const upsertTenantConfig = jest.fn();
const listConfigAudit = jest.fn();

jest.mock('../../../../server/modules/notifications/notification.repository', () => ({
  listOpsFeed: (...args: unknown[]) => listOpsFeed(...args),
  getTenantConfig: (...args: unknown[]) => getTenantConfig(...args),
  upsertTenantConfig: (...args: unknown[]) => upsertTenantConfig(...args),
  listConfigAudit: (...args: unknown[]) => listConfigAudit(...args),
  acknowledgeOpsFeed: jest.fn(),
  listInbox: jest.fn().mockResolvedValue([]),
  markInboxRead: jest.fn(),
  upsertPreference: jest.fn(),
  listDeliveries: jest.fn().mockResolvedValue([]),
  getPreferences: jest.fn().mockResolvedValue([]),
}));

jest.mock('../../../../server/modules/notifications/notification-dispatch.service', () => ({
  sendChannelTest: jest.fn().mockResolvedValue({ success: true }),
  dispatchNotification: jest.fn().mockResolvedValue({ success: true }),
  getMetrics: jest.fn().mockReturnValue({ sent_total: 0, failed_total: 0 }),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const notificationsRouter = require('../../../../server/modules/notifications/routes');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const managementRouter = require('../../../../server/modules/notifications/management-routes');

function buildNotifApp(opts: { user?: { id: number; role: string }; propertyId?: number }) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    if (opts.user) (req as { user?: unknown }).user = opts.user;
    if (opts.propertyId != null) (req as { propertyId?: number }).propertyId = opts.propertyId;
    next();
  });
  app.use('/api/v1/notifications', managementRouter);
  app.use('/api/v1/notifications', notificationsRouter);
  return app;
}

const ADMIN = { id: 42, role: 'admin' };

describe('A3 — notifications HTTP fail-closed without property context', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getTenantConfig.mockResolvedValue({ email_enabled: true });
    listOpsFeed.mockResolvedValue([]);
    listConfigAudit.mockResolvedValue([]);
  });

  it('GET /config/tenant sem propertyId → 403 e não lê tenant 1', async () => {
    const res = await request(buildNotifApp({ user: ADMIN })).get('/api/v1/notifications/config/tenant');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROPERTY_CONTEXT_REQUIRED');
    expect(getTenantConfig).not.toHaveBeenCalled();
  });

  it('GET /config/tenant com propertyId → 200 e usa o id do contexto', async () => {
    const res = await request(buildNotifApp({ user: ADMIN, propertyId: 5 })).get(
      '/api/v1/notifications/config/tenant',
    );
    expect(res.status).toBe(200);
    expect(getTenantConfig).toHaveBeenCalledWith(5);
  });

  it('GET /ops/feed sem propertyId → 403', async () => {
    const res = await request(buildNotifApp({ user: ADMIN })).get('/api/v1/notifications/ops/feed');
    expect(res.status).toBe(403);
    expect(listOpsFeed).not.toHaveBeenCalled();
  });

  it('GET /config/tenant/internal sem query propertyId → 400 (sem default 1)', async () => {
    process.env.NOTIFICATION_DISPATCH_SECRET = 'a3-test-secret';
    const res = await request(buildNotifApp({}))
      .get('/api/v1/notifications/config/tenant/internal')
      .set('x-notification-secret', 'a3-test-secret');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_PROPERTY_ID');
    expect(getTenantConfig).not.toHaveBeenCalled();
    delete process.env.NOTIFICATION_DISPATCH_SECRET;
  });

  it('GET /config/audit sem propertyId → 403', async () => {
    const res = await request(buildNotifApp({ user: ADMIN })).get('/api/v1/notifications/config/audit');
    expect(res.status).toBe(403);
    expect(listConfigAudit).not.toHaveBeenCalled();
  });
});
