jest.mock('../../api/v1/auth/refresh-token.service', () => ({
  queryDatabase: jest.fn(),
}));

const { queryDatabase } = require('../../api/v1/auth/refresh-token.service');
const svc = require('../../api/v1/tenancy/enterprise-membership.service');

describe('enterprise-membership.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.AUTH_ENTERPRISE_MEMBERSHIP_ENFORCEMENT;
  });

  it('returns ambiguous_membership when multiple active rows', async () => {
    process.env.AUTH_ENTERPRISE_MEMBERSHIP_ENFORCEMENT = 'true';
    (queryDatabase as jest.Mock).mockResolvedValue([
      { enterprise_id: 1, role: 'admin' },
      { enterprise_id: 2, role: 'admin' },
    ]);
    const result = await svc.resolveLoginEnterpriseClaim(10);
    expect(result).toEqual({ ok: false, code: 'ambiguous_membership', status: 403 });
  });

  it('returns single membership claim when enforcement on', async () => {
    process.env.AUTH_ENTERPRISE_MEMBERSHIP_ENFORCEMENT = 'true';
    (queryDatabase as jest.Mock).mockResolvedValue([{ enterprise_id: 3, role: 'admin' }]);
    const result = await svc.resolveLoginEnterpriseClaim(10);
    expect(result).toEqual({
      ok: true,
      enterpriseId: 'ent_3',
      enterprisePk: 3,
      enterpriseRole: 'admin',
    });
  });

  it('allows login without tenant when enforcement off and zero memberships', async () => {
    (queryDatabase as jest.Mock).mockResolvedValue([]);
    const result = await svc.resolveLoginEnterpriseClaim(10);
    expect(result).toEqual({
      ok: true,
      enterpriseId: null,
      enterprisePk: null,
      enterpriseRole: null,
    });
  });
});