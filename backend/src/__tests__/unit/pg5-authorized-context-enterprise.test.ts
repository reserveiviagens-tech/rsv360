/**
 * PG-5-authorized-context + enterprise_users (ADR-002 / ADR-004).
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import express from 'express';
import request from 'supertest';

import { PropertyRepository } from '../../../../server/modules/multi-property/db/property.repository';
import { createBindAuthorizedContextMiddleware } from '../../../../server/modules/multi-property/middleware/authorized-context.middleware';

const APP_SRC = join(__dirname, '../../../../backend/app.js');
const ENTERPRISE_CTX_SRC = join(__dirname, '../../middleware/enterprise-context.js');
const REPO_SRC = join(__dirname, '../../../../server/modules/multi-property/db/property.repository.ts');

describe('PG-5 authorized context + enterprise_users', () => {
  it('backend app stub does not force propertyId=1', () => {
    const src = readFileSync(APP_SRC, 'utf8');
    expect(src).not.toMatch(/req\.propertyId\s*=\s*1/);
  });

  it('repository references enterprise_users SQL', () => {
    const src = readFileSync(REPO_SRC, 'utf8');
    expect(src).toContain('FROM enterprise_users');
    expect(src).toContain('validateEnterpriseAccess');
  });

  it('enterprise context only applies ent_1 default when MULTI_PROPERTY_USE_DB is off', () => {
    const src = readFileSync(ENTERPRISE_CTX_SRC, 'utf8');
    expect(src).toContain("MULTI_PROPERTY_USE_DB !== 'true'");
    expect(src).toContain("req.enterpriseId = 'ent_1'");
  });

  it('validateUserAccess grants via enterprise membership when property_users missing', async () => {
    const repo = new PropertyRepository();
    await repo.init();
    const created = await repo.createProperty({ name: 'Enterprise scoped', owner_id: 99, enterprise_id: 1 });
    await repo.removeUserFromProperty(created.id, 1).catch(() => undefined);
    const viaEnterprise = await repo.validateUserAccess(created.id, 1);
    expect(viaEnterprise).toBe(true);
  });

  it('bindAuthorizedContext rejects guest route without property header', async () => {
    const repo = new PropertyRepository();
    await repo.init();
    const app = express();
    app.use((req, _res, next) => {
      (req as { user?: { id: number } }).user = { id: 1 };
      next();
    });
    app.use(createBindAuthorizedContextMiddleware(repo, { requireProperty: true }));
    app.get('/ping', (req, res) => res.json({ propertyId: req.propertyId }));

    const res = await request(app).get('/ping');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROPERTY_CONTEXT_REQUIRED');
  });

  it('bindAuthorizedContext accepts valid property membership', async () => {
    const repo = new PropertyRepository();
    await repo.init();
    const app = express();
    app.use((req, _res, next) => {
      (req as { user?: { id: number } }).user = { id: 1 };
      next();
    });
    app.use(createBindAuthorizedContextMiddleware(repo, { requireProperty: true }));
    app.get('/ping', (req, res) => res.json({ propertyId: req.propertyId, ctx: req.authorizedContext }));

    const res = await request(app).get('/ping').set('x-property-id', '1');
    expect(res.status).toBe(200);
    expect(res.body.propertyId).toBe(1);
    expect(res.body.ctx?.userId).toBe(1);
  });
});