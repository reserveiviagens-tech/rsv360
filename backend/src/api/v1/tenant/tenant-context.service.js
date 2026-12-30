const { getJwtSecret } = require('@rsv360/shared');
const { verifyAccessToken } = require('../auth/jwt-verify');
const { parseEntId } = require('../tenancy/enterprise-id');

/**
 * Public tenant probe — no membership; invalid Bearer is rejected (fail closed).
 * @param {string | null | undefined} bearerToken
 * @param {string | null | undefined} enterpriseHintRaw
 */
function buildPublicTenantContextResponse(bearerToken, enterpriseHintRaw) {
  const secret = getJwtSecret();

  if (typeof bearerToken === 'string' && bearerToken.length > 0) {
    const accessPayload = verifyAccessToken(bearerToken, secret);
    if (accessPayload !== null) {
      return {
        status: 400,
        body: {
          error: 'use_authenticated_context',
          message: 'Use GET /api/v1/tenant/context com o mesmo Bearer',
        },
      };
    }
    return { status: 401, body: { error: 'invalid_token' } };
  }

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

module.exports = { buildPublicTenantContextResponse };