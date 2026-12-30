const { getJwtSecret } = require('@rsv360/shared');
const { extractBearerToken, verifyAccessToken } = require('../api/v1/auth/jwt-verify');
const { parseEntId } = require('../api/v1/tenancy/enterprise-id');
const {
  assertUserHasActiveMembership,
} = require('../api/v1/tenancy/enterprise-membership.service');

/**
 * 4R-b — JWT is source of truth for tenant; header must not expand scope.
 */
function requireEnterpriseMembership(options = {}) {
  const { allowHeaderContext = true } = options;

  return async (req, res, next) => {
    try {
      const token = extractBearerToken(req);
      if (!token) {
        return res.status(401).json({ error: 'unauthorized', message: 'Token ausente' });
      }

      const payload = verifyAccessToken(token, getJwtSecret());
      if (!payload) {
        return res.status(401).json({ error: 'unauthorized', message: 'Token inválido' });
      }

      const userId = payload.userId ?? payload.sub ?? payload.id;
      const claimEnt = payload.enterpriseId ?? payload.enterprise_id ?? null;
      const parsed = parseEntId(claimEnt);
      if (!parsed.ok) {
        return res.status(403).json({ error: 'no_tenant_context' });
      }

      if (allowHeaderContext) {
        const header =
          req.header('X-Enterprise-Id') ||
          req.header('x-enterprise-id') ||
          req.enterpriseId;
        if (header && String(header).trim()) {
          const headerParsed = parseEntId(String(header).trim());
          if (headerParsed.ok && headerParsed.canonical !== parsed.canonical) {
            return res.status(403).json({ error: 'enterprise_header_mismatch' });
          }
        }
      }

      let active;
      try {
        active = await assertUserHasActiveMembership(userId, parsed.enterprisePk);
      } catch {
        return res.status(503).json({ error: 'membership_service_unavailable' });
      }

      if (!active) {
        return res.status(403).json({ error: 'membership_revoked' });
      }

      req.authorizedEnterpriseId = parsed.canonical;
      req.authorizedEnterprisePk = parsed.enterprisePk;
      req.authenticatedUserId = Number(userId);
      req.enterpriseRole = payload.enterpriseRole ?? null;
      return next();
    } catch (err) {
      console.error('[requireEnterpriseMembership]', err.message);
      return res.status(500).json({ error: 'internal_error' });
    }
  };
}

module.exports = { requireEnterpriseMembership };