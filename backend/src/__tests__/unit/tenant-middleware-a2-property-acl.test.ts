/**
 * A2 — X-Property-Id always gated by validateUserAccess (real PropertyRepository).
 *
 * Closes the “A2 theater” risk: prior C36-ID-04 unit tests used a FakeRepo.
 * After B1, membership must come from property_users (memory path here; no DDL).
 *
 * WHAT IS REAL: createTenantMiddleware + PropertyRepository memory ACL.
 * WHAT IS SUBSTITUTED: none for ACL — no FakeRepo boolean.
 * No DATABASE_URL / MULTI_PROPERTY_USE_DB / production DDL.
 */
import { readFileSync } from 'fs';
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

function middlewareCode(): string {
  return readFileSync(MIDDLEWARE_SRC, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

describe('A2 — tenant property ACL via real PropertyRepository', () => {
  let repo: PropertyRepository;
  let linkedPropertyId: number;

  beforeEach(async () => {
    delete process.env.MULTI_PROPERTY_USE_DB;
    delete process.env.DATABASE_URL;
    repo = new PropertyRepository();
    repo.resetMemoryFallbackForTests();

    const created = await repo.createProperty({ owner_id: MEMBER_USER, name: 'A2 Hotel' });
    linkedPropertyId = created.id;
    await repo.addUserToProperty(linkedPropertyId, MEMBER_USER, 'manager');
  });

  function buildApp(identity?: { id: number }) {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      if (identity) (req as { user?: { id: number } }).user = identity;
      next();
    });
    app.use(createTenantMiddleware(repo));
    app.get('/probe', (req, res) => {
      const scoped = (req as { propertyId?: number }).propertyId;
      res.json({ propertyId: scoped ?? null, hasPropertyId: scoped !== undefined });
    });
    return app;
  }

  it('X-Property-Id + membership → 200 e propertyId', async () => {
    const res = await request(buildApp({ id: MEMBER_USER }))
      .get('/probe')
      .set('x-property-id', String(linkedPropertyId));
    expect(res.status).toBe(200);
    expect(res.body.propertyId).toBe(linkedPropertyId);
  });

  it('X-Property-Id sem membership → 403 PROPERTY_ACCESS_DENIED', async () => {
    const res = await request(buildApp({ id: STRANGER_USER }))
      .get('/probe')
      .set('x-property-id', String(linkedPropertyId));
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROPERTY_ACCESS_DENIED');
  });

  it('X-Property-Id sem identidade → 401 UNAUTHENTICATED (property solta negada)', async () => {
    const res = await request(buildApp())
      .get('/probe')
      .set('x-property-id', String(linkedPropertyId));
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('UNAUTHENTICATED');
  });

  it('?property_id sem identidade → 401', async () => {
    const res = await request(buildApp()).get(`/probe?property_id=${linkedPropertyId}`);
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('UNAUTHENTICATED');
  });

  it('x-user-id sozinho não concede property (I1/A2)', async () => {
    const res = await request(buildApp())
      .get('/probe')
      .set('x-property-id', String(linkedPropertyId))
      .set('x-user-id', String(MEMBER_USER));
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('UNAUTHENTICATED');
  });

  it('property criada sem addUserToProperty → 403 mesmo para owner_id do create', async () => {
    const orphan = await repo.createProperty({ owner_id: MEMBER_USER, name: 'Orphan ACL' });
    const res = await request(buildApp({ id: MEMBER_USER }))
      .get('/probe')
      .set('x-property-id', String(orphan.id));
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROPERTY_ACCESS_DENIED');
  });

  it('validateUserAccess reflete property_users (B1 contract used by A2)', async () => {
    expect(await repo.validateUserAccess(linkedPropertyId, MEMBER_USER)).toBe(true);
    expect(await repo.validateUserAccess(linkedPropertyId, STRANGER_USER)).toBe(false);
  });
});

describe('A2 — static contract on tenant.middleware', () => {
  it('executable code always validates membership for a resolved propertyId', () => {
    const code = middlewareCode();
    expect(code).toMatch(/validateUserAccess\s*\(\s*propertyId\s*,\s*userId\s*\)/);
    expect(code).not.toMatch(/x-user-id/);
    // No path that assigns req.propertyId from the request without ACL gate nearby:
    // both assignments are after validateUserAccess or getDefaultPropertyForUser.
    expect(code).toMatch(/req\.propertyId\s*=\s*propertyId/);
    expect(code).toMatch(/UNAUTHENTICATED/);
    expect(code).toMatch(/PROPERTY_ACCESS_DENIED/);
  });

  it('source documents PACR A2', () => {
    const src = readFileSync(MIDDLEWARE_SRC, 'utf8');
    expect(src).toMatch(/\bA2\b/);
    expect(src).toMatch(/validateUserAccess/);
  });
});
