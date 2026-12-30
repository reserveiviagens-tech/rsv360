jest.mock('@rsv360/shared', () => ({
  getJwtSecret: () => 'tenant-context-test-secret',
}));

jest.mock('../../api/v1/auth/jwt-verify', () => ({
  verifyAccessToken: jest.fn(),
}));

const { verifyAccessToken } = require('../../api/v1/auth/jwt-verify');
const { buildPublicTenantContextResponse } = require('../../api/v1/tenant/tenant-context.service');

describe('tenant-context.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects invalid bearer on public probe', () => {
    (verifyAccessToken as jest.Mock).mockReturnValue(null);
    const outcome = buildPublicTenantContextResponse('bad.jwt.token', null);
    expect(outcome.status).toBe(401);
    expect(outcome.body.error).toBe('invalid_token');
  });

  it('directs valid bearer to authenticated context route', () => {
    (verifyAccessToken as jest.Mock).mockReturnValue({ userId: 1, enterpriseId: 'ent_1' });
    const outcome = buildPublicTenantContextResponse('good.jwt.token', null);
    expect(outcome.status).toBe(400);
    expect(outcome.body.error).toBe('use_authenticated_context');
  });

  it('returns non-authoritative hint without bearer', () => {
    const outcome = buildPublicTenantContextResponse(undefined, 'ent_42');
    expect(outcome.status).toBe(200);
    expect(outcome.body.hintEnterpriseId).toBe('ent_42');
    expect(outcome.body.authoritative).toBe(false);
  });
});