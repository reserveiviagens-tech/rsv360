/**
 * D4 — tenant deny emits a masked audit event.
 * No email, JWT, cookie, body, or x-user-id in the log line.
 *
 * WHAT IS REAL: optionalJwt, authenticateJwt, tenant middleware,
 * PropertyRepository memory ACL, properties router.
 * No DATABASE_URL / MULTI_PROPERTY_USE_DB / DDL.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import express from 'express';
import request from 'supertest';

import { propertyRepository } from '../../../../server/modules/multi-property/db/property.repository';
import { createTenantMiddleware } from '../../../../server/modules/multi-property/middleware/tenant.middleware';
import multiPropertyRouter from '../../../../server/modules/multi-property/routes';
import { emitTenantDenyAudit } from '../../../../server/modules/multi-property/audit/tenant-deny-audit';

const { signJwt } = require('../../api/v1/auth/jwt-verify');
const { optionalJwt } = require('../../../../server/middleware/auth.middleware');

const MEMBER_USER = 42;
const STRANGER_USER = 7;
const secret = process.env.JWT_SECRET as string;
const EMAIL = 'staff@test.local';

const TENANT_SRC = join(
  __dirname,
  '../../../../server/modules/multi-property/middleware/tenant.middleware.ts',
);
const ROUTES_SRC = join(
  __dirname,
  '../../../../server/modules/multi-property/routes/properties.routes.ts',
);

function bearer(userId: number, role = 'user') {
  const token = signJwt(
    { userId, email: EMAIL, name: 'Staff', role, enterpriseId: 'ent_1' },
    secret,
    900,
  );
  return `Bearer ${token}`;
}

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use(optionalJwt);
  app.use(createTenantMiddleware(propertyRepository));
  app.use('/api/properties', multiPropertyRouter);
  app.get('/probe', (req, res) => {
    const scoped = (req as { propertyId?: number }).propertyId;
    res.json({
      propertyId: scoped ?? null,
      userId: req.user?.id ?? null,
    });
  });
  return app;
}

function denyAuditLines(spy: jest.SpyInstance): string[] {
  return spy.mock.calls
    .map((call) => String(call[0] ?? ''))
    .filter((line) => line.includes('[AUTHZ][TENANT-DENY]'));
}

function parseAudit(line: string): Record<string, unknown> {
  const json = line.replace('[AUTHZ][TENANT-DENY] ', '');
  return JSON.parse(json) as Record<string, unknown>;
}

function assertNoPii(line: string, token?: string) {
  expect(line).not.toContain(EMAIL);
  expect(line).not.toContain('Staff');
  expect(line).not.toMatch(/Bearer\s+/i);
  expect(line).not.toMatch(/eyJ[A-Za-z0-9_-]+\./);
  if (token) {
    expect(line).not.toContain(token.replace(/^Bearer\s+/i, ''));
  }
}

describe('D4 — masked tenant deny audit', () => {
  const app = buildApp();
  let linkedPropertyId: number;
  let info: jest.SpyInstance;

  beforeEach(async () => {
    delete process.env.MULTI_PROPERTY_USE_DB;
    delete process.env.DATABASE_URL;
    delete process.env.WS15_MEMBERSHIP_AUTHORITY;
    propertyRepository.resetMemoryFallbackForTests();
    const created = await propertyRepository.createProperty({
      owner_id: MEMBER_USER,
      name: 'D4 Hotel',
    });
    linkedPropertyId = created.id;
    await propertyRepository.addUserToProperty(linkedPropertyId, MEMBER_USER, 'owner');
    info = jest.spyOn(console, 'info').mockImplementation(() => {});
  });

  afterEach(() => {
    info.mockRestore();
  });

  it('sem JWT + X-Property-Id → 401 e audit mascarado', async () => {
    const res = await request(app)
      .get('/probe')
      .set('x-user-id', String(MEMBER_USER))
      .set('x-property-id', String(linkedPropertyId));
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('UNAUTHENTICATED');

    const lines = denyAuditLines(info);
    expect(lines).toHaveLength(1);
    const payload = parseAudit(lines[0]);
    expect(payload.code).toBe('UNAUTHENTICATED');
    expect(payload.status).toBe(401);
    expect(payload.actorId).toBeNull();
    expect(payload.requestedPropertyId).toBe(linkedPropertyId);
    expect(payload.surface).toBe('tenant-middleware');
    assertNoPii(lines[0]);
    expect(lines[0]).not.toContain('x-user-id');
  });

  it('JWT stranger + property alheia → 403 e audit sem e-mail/JWT', async () => {
    const auth = bearer(STRANGER_USER);
    const res = await request(app)
      .get('/probe')
      .set('Authorization', auth)
      .set('x-property-id', String(linkedPropertyId));
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROPERTY_ACCESS_DENIED');

    const lines = denyAuditLines(info);
    expect(lines).toHaveLength(1);
    const payload = parseAudit(lines[0]);
    expect(payload.code).toBe('PROPERTY_ACCESS_DENIED');
    expect(payload.status).toBe(403);
    expect(payload.actorId).toBe(STRANGER_USER);
    expect(payload.requestedPropertyId).toBe(linkedPropertyId);
    assertNoPii(lines[0], auth);
  });

  it('GET /api/properties/:id stranger → 403 membership auditada', async () => {
    const auth = bearer(STRANGER_USER);
    const res = await request(app)
      .get(`/api/properties/${linkedPropertyId}`)
      .set('Authorization', auth);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROPERTY_ACCESS_DENIED');

    const lines = denyAuditLines(info);
    expect(lines.length).toBeGreaterThanOrEqual(1);
    const payload = parseAudit(lines[lines.length - 1]);
    expect(payload.code).toBe('PROPERTY_ACCESS_DENIED');
    expect(payload.actorId).toBe(STRANGER_USER);
    expect(payload.requestedPropertyId).toBe(linkedPropertyId);
    expect(payload.surface).toBe('properties-routes');
    assertNoPii(lines.join('\n'), auth);
  });

  it('acesso permitido não emite tenant-deny', async () => {
    const res = await request(app)
      .get('/probe')
      .set('Authorization', bearer(MEMBER_USER))
      .set('x-property-id', String(linkedPropertyId));
    expect(res.status).toBe(200);
    expect(denyAuditLines(info)).toHaveLength(0);
  });

  it('helper descarta e-mail, token e body se forem passados', () => {
    const req = {
      method: 'GET',
      path: '/probe',
      originalUrl: '/probe?email=staff@test.local',
    } as express.Request;

    emitTenantDenyAudit(req, {
      code: 'PROPERTY_ACCESS_DENIED',
      status: 403,
      actorId: STRANGER_USER,
      requestedPropertyId: 9,
      surface: 'tenant-middleware',
      email: EMAIL,
      authorization: 'Bearer secret-token',
      body: { cpf: '00000000000' },
    } as never);

    const lines = denyAuditLines(info);
    expect(lines).toHaveLength(1);
    const payload = parseAudit(lines[0]);
    expect(payload.email).toBeUndefined();
    expect(payload.authorization).toBeUndefined();
    expect(payload.body).toBeUndefined();
    expect(String(payload.path)).not.toContain('?');
    assertNoPii(lines[0]);
    expect(lines[0]).not.toContain('00000000000');
    expect(lines[0]).not.toContain('secret-token');
  });

  it('tenant middleware e properties routes chamam emitTenantDenyAudit', () => {
    expect(readFileSync(TENANT_SRC, 'utf8')).toMatch(/emitTenantDenyAudit/);
    expect(readFileSync(ROUTES_SRC, 'utf8')).toMatch(/emitTenantDenyAudit/);
  });
});
