/**
 * PG-5-tests-idor — enterprise/property/customer relationship regression matrix.
 */
import express from 'express';
import request from 'supertest';

import { PropertyRepository } from '../../../../server/modules/multi-property/db/property.repository';
import { createBindAuthorizedContextMiddleware } from '../../../../server/modules/multi-property/middleware/authorized-context.middleware';
import { CustomerRelationshipRepository } from '../../../../server/modules/crm/db/customer-relationship.repository';

describe('PG-5 IDOR / tenancy matrix', () => {
  it('property membership: user A cannot access property B without link', async () => {
    const repo = new PropertyRepository();
    await repo.init();
    const propB = await repo.createProperty({ name: 'Hotel B', owner_id: 88, enterprise_id: 2 });
    await repo.addUserToProperty(1, 1, 'owner');
    expect(await repo.validateUserAccess(propB.id, 1)).toBe(false);
    expect(await repo.validateUserAccess(1, 1)).toBe(true);
  });

  it('enterprise membership grants property access when enterprise_id aligns', async () => {
    const repo = new PropertyRepository();
    await repo.init();
    const prop = await repo.createProperty({ name: 'Ent hotel', owner_id: 50, enterprise_id: 1 });
    expect(await repo.validateUserAccess(prop.id, 1)).toBe(true);
  });

  it('authorized context denies cross-property header for user without membership', async () => {
    const repo = new PropertyRepository();
    await repo.init();
    const other = await repo.createProperty({ name: 'Outro', owner_id: 77, enterprise_id: 2 });
    const app = express();
    app.use((req, _res, next) => {
      (req as { user?: { id: number } }).user = { id: 1 };
      next();
    });
    app.use(createBindAuthorizedContextMiddleware(repo, { requireProperty: true }));
    app.get('/ping', (_req, res) => res.sendStatus(200));
    const res = await request(app).get('/ping').set('x-property-id', String(other.id));
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROPERTY_ACCESS_DENIED');
  });

  it('ADR-003: customer relationship does not grant operator validateUserAccess', async () => {
    const propRepo = new PropertyRepository();
    await propRepo.init();
    const customerRepo = new CustomerRelationshipRepository(propRepo);
    const prop = await propRepo.createProperty({ name: 'CRM only', owner_id: 90, enterprise_id: 1 });
    await customerRepo.upsertRelationship({ customer_id: 500, property_id: prop.id, source: 'test' });
    const rel = await customerRepo.getRelationship(500, prop.id);
    expect(rel).not.toBeNull();
    expect(await propRepo.validateUserAccess(prop.id, 500)).toBe(false);
  });

  it('customer relationship upsert resolves enterprise_id from property', async () => {
    const propRepo = new PropertyRepository();
    await propRepo.init();
    const customerRepo = new CustomerRelationshipRepository(propRepo);
    const prop = await propRepo.createProperty({ name: 'Rel', owner_id: 91, enterprise_id: 1 });
    const rel = await customerRepo.upsertRelationship({
      customer_id: 501,
      property_id: prop.id,
      source: 'manual',
    });
    expect(rel?.enterprise_id).toBe(1);
    expect(rel?.property_id).toBe(prop.id);
  });
});