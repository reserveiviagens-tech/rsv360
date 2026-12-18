import request from 'supertest';
import express from 'express';
import { enterpriseContextMiddleware } from '../../middleware/enterprise-context';
import { tenantRouter } from '../../api/v1/tenant/routes';

function buildTenantApp(user?: { id: number; enterpriseId?: string }) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    if (user) (req as { user?: { id: number; enterpriseId?: string } }).user = user;
    next();
  });
  app.use('/api/v1', enterpriseContextMiddleware);
  app.use('/api/v1/tenant', tenantRouter);
  return app;
}

describe('tenant v1 context — A4 JWT bind', () => {
  it('sem JWT e sem header → enterpriseId null (nunca ent_1)', async () => {
    const response = await request(buildTenantApp()).get('/api/v1/tenant/context');
    expect(response.status).toBe(200);
    expect(response.body.enterpriseId).toBeNull();
  });

  it('JWT claim ent_42 + header igual → 200 com claim', async () => {
    const response = await request(buildTenantApp({ id: 42, enterpriseId: 'ent_42' }))
      .get('/api/v1/tenant/context')
      .set('X-Enterprise-Id', 'ent_42');
    expect(response.status).toBe(200);
    expect(response.body.enterpriseId).toBe('ent_42');
  });

  it('header sem JWT → 401 UNAUTHENTICATED', async () => {
    const response = await request(buildTenantApp())
      .get('/api/v1/tenant/context')
      .set('X-Enterprise-Id', 'ent_42');
    expect(response.status).toBe(401);
    expect(response.body.code).toBe('UNAUTHENTICATED');
  });
});
