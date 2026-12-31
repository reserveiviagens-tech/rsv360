const { extractBearerToken } = require('../api/v1/auth/jwt-verify');
const { authorizeEnterpriseMembershipFromBearer } = require('../api/v1/tenancy/authorize-enterprise-membership');

/**
 * 4R-b — JWT is source of truth for tenant; header must not expand scope.
 */
function requireEnterpriseMembership() {
  return async (req, res, next) => {
    try {
      const bearerToken = extractBearerToken(req);
      const outcome = await authorizeEnterpriseMembershipFromBearer(bearerToken, req);
      if (!outcome.ok) {
        return res.status(outcome.status).json(outcome.body);
      }

      req.authorizedEnterpriseId = outcome.authorizedEnterpriseId;
      req.authorizedEnterprisePk = outcome.authorizedEnterprisePk;
      req.authenticatedUserId = outcome.authenticatedUserId;
      req.enterpriseRole = outcome.enterpriseRole;
      return next();
    } catch (err) {
      console.error('[requireEnterpriseMembership]', err.message);
      return res.status(500).json({ error: 'internal_error' });
    }
  };
}

module.exports = { requireEnterpriseMembership };