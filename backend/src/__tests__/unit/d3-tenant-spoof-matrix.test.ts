/**
 * D3 — spoof matrix on the real tenant chain + /api/properties.
 * x-user-id is never identity. X-Property-Id requires membership.
 * Missing default never becomes property 1.
 *
 * WHAT IS REAL: optionalJwt, authenticateJwt, tenant middleware,
 * PropertyRepository memory ACL, properties router.
 * No DATABASE_URL / MULTI_PROPERTY_USE_DB / DDL.
 */
import express from 'express';
import request from 'supertest';

import { propertyRepository } from '../../../../server/modules/multi-property/db/property.repository';
import { createTenantMiddleware } from '../../../../server/modules/multi-property/middleware/tenant.middleware';
import multiPropertyRouter from '../../../../server/modules/multi-property/routes';

const { signJwt } = require('../../api/v1/auth/jwt-verify');
const { optionalJwt } = require('../../../../server/middleware/auth.middleware');

const MEMBER_USER = 42;
const STRANGER_USER = 7;
const secret = process.env.JWT_SECRET as string;

function bearer(userId: number, role = 'user') {
  const token = signJwt(
    { userId, email: 'staff@test.local', name: 'Staff', role, enterpriseId: 'ent_1' },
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

describe('D3 — tenant spoof matrix', () => {
  const app = buildApp();
  let linkedPropertyId: number;

  beforeEach(async () => {
    delete process.env.MULTI_PROPERTY_USE_DB;
    delete process.env.DATABASE_URL;
    delete process.env.WS15_MEMBERSHIP_AUTHORITY;
    propertyRepository.resetMemoryFallbackForTests();
    const created = await propertyRepository.createProperty({
      owner_id: MEMBER_USER,
      name: 'D3 Hotel',
    });
    linkedPropertyId = created.id;
    await propertyRepository.addUserToProperty(linkedPropertyId, MEMBER_USER, 'owner');
  });

  it('sem JWT + x-user-id + X-Property-Id → 401', async () => {
    const res = await request(app)
      .get('/probe')
      .set('x-user-id', String(MEMBER_USER))
      .set('x-property-id', String(linkedPropertyId));
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('UNAUTHENTICATED');
  });

  it('JWT stranger + X-Property-Id da property alheia → 403', async () => {
    const res = await request(app)
      .get('/probe')
      .set('Authorization', bearer(STRANGER_USER))
      .set('x-property-id', String(linkedPropertyId));
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROPERTY_ACCESS_DENIED');
  });

  it('JWT member + x-user-id de stranger ignora o header e usa o JWT', async () => {
    const res = await request(app)
      .get('/probe')
      .set('Authorization', bearer(MEMBER_USER))
      .set('x-user-id', String(STRANGER_USER))
      .set('x-property-id', String(linkedPropertyId));
    expect(res.status).toBe(200);
    expect(res.body.userId).toBe(MEMBER_USER);
    expect(res.body.propertyId).toBe(linkedPropertyId);
  });

  it('JWT stranger sem property default → propertyId ausente, nunca 1', async () => {
    const res = await request(app)
      .get('/probe')
      .set('Authorization', bearer(STRANGER_USER));
    expect(res.status).toBe(200);
    expect(res.body.propertyId).toBeNull();
    expect(res.body.propertyId).not.toBe(1);
    expect(res.body.userId).toBe(STRANGER_USER);
  });

  it('GET /api/properties/:id stranger → 403 membership negada', async () => {
    const res = await request(app)
      .get(`/api/properties/${linkedPropertyId}`)
      .set('Authorization', bearer(STRANGER_USER));
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROPERTY_ACCESS_DENIED');
  });

  it('GET /api/properties stranger não lista property 1 do seed', async () => {
    const res = await request(app)
      .get('/api/properties')
      .set('Authorization', bearer(STRANGER_USER));
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });

  it('POST /switch com userId no body → 400 (schema strict)', async () => {
    const res = await request(app)
      .post('/api/properties/switch')
      .set('Authorization', bearer(MEMBER_USER))
      .send({ propertyId: linkedPropertyId, userId: STRANGER_USER });
    expect(res.status).toBe(400);
  });

  it('POST /switch stranger → 403', async () => {
    const res = await request(app)
      .post('/api/properties/switch')
      .set('Authorization', bearer(STRANGER_USER))
      .send({ propertyId: linkedPropertyId });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROPERTY_ACCESS_DENIED');
  });

  it('JWT inválido + X-Property-Id → 401', async () => {
    const res = await request(app)
      .get('/probe')
      .set('Authorization', 'Bearer not-a-jwt')
      .set('x-property-id', String(linkedPropertyId));
    expect(res.status).toBe(401);
  });
});
