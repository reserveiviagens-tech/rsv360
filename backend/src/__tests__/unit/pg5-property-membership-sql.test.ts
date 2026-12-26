/**
 * PG-5-membership-sql — property_users is authoritative when MULTI_PROPERTY_USE_DB; no propertyId=1 fallback.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import express from 'express';
import request from 'supertest';

import { PropertyRepository } from '../../../../server/modules/multi-property/db/property.repository';
import { createTenantMiddleware } from '../../../../server/modules/multi-property/middleware/tenant.middleware';

const REPO_SRC = join(__dirname, '../../../../server/modules/multi-property/db/property.repository.ts');
const MIDDLEWARE_SRC = join(
  __dirname,
  '../../../../server/modules/multi-property/middleware/tenant.middleware.ts',
);

describe('PG-5 membership SQL / authz (no Map bypass)', () => {
  it('repository source does not default property to id 1', () => {
    const src = readFileSync(REPO_SRC, 'utf8');
    expect(src).not.toMatch(/properties\[0\]\?\.id\s*\|\|\s*1/);
    expect(src).not.toMatch(/role:\s*'owner'.*first property/i);
    expect(src).toContain('revoked_at IS NULL');
    expect(src).toContain('SELECT 1 FROM property_users LIMIT 0');
    expect(src).not.toMatch(/create table if not exists property_users/i);
  });

  it('tenant middleware does not assign propertyId = 1', () => {
    const src = readFileSync(MIDDLEWARE_SRC, 'utf8');
    expect(src).not.toMatch(/propertyId\s*=\s*1/);
    expect(src).toContain('PROPERTY_CONTEXT_REQUIRED');
  });

  it('listPropertiesByUser returns empty without membership (in-memory test fallback)', async () => {
    const repo = new PropertyRepository();
    await repo.init();
    const orphanOwnerId = 4242;
    await repo.createProperty({ name: 'Orfa sem membership', owner_id: orphanOwnerId });
    const list = await repo.listPropertiesByUser(orphanOwnerId);
    expect(list).toHaveLength(0);
  });

  it('getDefaultPropertyForUser returns null when user has no membership', async () => {
    const repo = new PropertyRepository();
    await repo.init();
    const defaultId = await repo.getDefaultPropertyForUser(4242);
    expect(defaultId).toBeNull();
  });

  it('tenant middleware returns 403 when authenticated user has no membership', async () => {
    const repo = new PropertyRepository();
    await repo.init();
    const app = express();
    app.use((req, _res, next) => {
      (req as { user?: { id: number } }).user = { id: 4242 };
      next();
    });
    app.use(createTenantMiddleware(repo));
    app.get('/ping', (req, res) => res.json({ propertyId: req.propertyId }));

    const res = await request(app).get('/ping');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROPERTY_CONTEXT_REQUIRED');
  });

  it('tenant middleware allows explicit x-property-id without user when header present', async () => {
    const repo = new PropertyRepository();
    await repo.init();
    const app = express();
    app.use(createTenantMiddleware(repo));
    app.get('/ping', (req, res) => res.json({ propertyId: req.propertyId }));

    const res = await request(app).get('/ping').set('x-property-id', '7');
    expect(res.status).toBe(200);
    expect(res.body.propertyId).toBe(7);
  });
});