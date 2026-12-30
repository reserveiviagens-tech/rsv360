import request from 'supertest';
import express from 'express';
import { enterpriseContextMiddleware } from '../../middleware/enterprise-context';
import { tenantRouter } from '../../api/v1/tenant/routes';

jest.mock('@rsv360/shared', () => ({
  getJwtSecret: () => 'test-secret-for-tenant-context',
}));

jest.mock('../../api/v1/auth/jwt-verify', () => {
  const actual = jest.requireActual('../../api/v1/auth/jwt-verify');
  return {
    ...actual,
    verifyAccessToken: jest.fn(),
    extractBearerToken: actual.extractBearerToken,
  };
});

jest.mock('../../api/v1/tenancy/enterprise-membership.service', () => ({
  assertUserHasActiveMembership: jest.fn(),
}));

const { verifyAccessToken } = require('../../api/v1/auth/jwt-verify');
const { assertUserHasActiveMembership } = require('../../api/v1/tenancy/enterprise-membership.service');

function buildTenantApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/v1', enterpriseContextMiddleware);
  app.use('/api/v1/tenant', tenantRouter);
  return app;
}

describe('tenant v1 context (PG5 I1)', () => {
  const app = buildTenantApp();

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.MULTI_PROPERTY_USE_DB = 'true';
  });

  afterEach(() => {
    delete process.env.MULTI_PROPERTY_USE_DB;
  });

  it('public context has no ent_1 default', async () => {
    const response = await request(app).get('/api/v1/tenant/context/public');
    expect(response.status).toBe(200);
    expect(response.body.authenticated).toBe(false);
    expect(response.body.authoritative).toBe(false);
    expect(response.body.enterpriseId).toBeUndefined();
  });

  it('public context echoes header as non-authoritative hint', async () => {
    const response = await request(app)
      .get('/api/v1/tenant/context/public')
      .set('X-Enterprise-Id', 'ent_42');
    expect(response.status).toBe(200);
    expect(response.body.hintEnterpriseId).toBe('ent_42');
    expect(response.body.authoritative).toBe(false);
  });

  it('public context rejects any Authorization header', async () => {
    const response = await request(app)
      .get('/api/v1/tenant/context/public')
      .set('Authorization', 'Bearer invalid.token.value');
    expect(response.status).toBe(400);
    expect(response.body.error).toBe('use_authenticated_context');
  });

  it('authenticated context requires bearer and membership', async () => {
    (verifyAccessToken as jest.Mock).mockReturnValue({
      userId: 1,
      enterpriseId: 'ent_2',
      enterpriseRole: 'admin',
    });
    (assertUserHasActiveMembership as jest.Mock).mockResolvedValue(true);

    const response = await request(app)
      .get('/api/v1/tenant/context')
      .set('Authorization', 'Bearer test.jwt.here');

    expect(response.status).toBe(200);
    expect(response.body.enterpriseId).toBe('ent_2');
    expect(response.body.authenticated).toBe(true);
  });

  it('rejects header mismatch with JWT tenant', async () => {
    (verifyAccessToken as jest.Mock).mockReturnValue({
      userId: 1,
      enterpriseId: 'ent_2',
    });
    (assertUserHasActiveMembership as jest.Mock).mockResolvedValue(true);

    const response = await request(app)
      .get('/api/v1/tenant/context')
      .set('Authorization', 'Bearer test.jwt.here')
      .set('X-Enterprise-Id', 'ent_99');

    expect(response.status).toBe(403);
    expect(response.body.error).toBe('enterprise_header_mismatch');
  });
});