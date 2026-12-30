const { parseEntId } = require('../tenancy/enterprise-id');

/**
 * Public tenant hint only — no Bearer parsing (Authorization rejected in route middleware).
 * @param {string | null | undefined} enterpriseHintRaw
 */
function buildPublicTenantContextHintResponse(enterpriseHintRaw) {
  if (enterpriseHintRaw && String(enterpriseHintRaw).trim()) {
    const parsed = parseEntId(String(enterpriseHintRaw).trim());
    if (!parsed.ok) {
      return { status: 400, body: { error: 'invalid_enterprise_id' } };
    }
    return {
      status: 200,
      body: {
        authenticated: false,
        hintEnterpriseId: parsed.canonical,
        authoritative: false,
      },
    };
  }

  return {
    status: 200,
    body: { authenticated: false, authoritative: false },
  };
}

const PUBLIC_CONTEXT_REQUIRES_AUTH_BODY = {
  error: 'use_authenticated_context',
  message: 'Use GET /api/v1/tenant/context com o mesmo Bearer',
};

module.exports = {
  buildPublicTenantContextHintResponse,
  PUBLIC_CONTEXT_REQUIRES_AUTH_BODY,
};