const { buildPublicTenantContextHintResponse } = require('../../api/v1/tenant/tenant-context.service');

describe('tenant-context.service', () => {
  it('returns non-authoritative hint', () => {
    const outcome = buildPublicTenantContextHintResponse('ent_42');
    expect(outcome.status).toBe(200);
    expect(outcome.body.hintEnterpriseId).toBe('ent_42');
    expect(outcome.body.authoritative).toBe(false);
  });

  it('returns empty public probe without hint', () => {
    const outcome = buildPublicTenantContextHintResponse(undefined);
    expect(outcome.status).toBe(200);
    expect(outcome.body.authenticated).toBe(false);
    expect(outcome.body.authoritative).toBe(false);
  });

  it('rejects invalid hint format', () => {
    const outcome = buildPublicTenantContextHintResponse('ent_0');
    expect(outcome.status).toBe(400);
    expect(outcome.body.error).toBe('invalid_enterprise_id');
  });
});