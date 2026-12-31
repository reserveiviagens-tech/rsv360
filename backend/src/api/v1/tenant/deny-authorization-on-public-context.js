const { PUBLIC_CONTEXT_REQUIRES_AUTH_BODY } = require('./tenant-context.service');

/**
 * /context/public is anonymous-only; any Authorization header must use GET /context.
 * CodeQL: no JWT verify here — avoids user-controlled branch before crypto check.
 */
function denyAuthorizationOnPublicTenantContext(req, res, next) {
  const headerValue = req.get('Authorization');
  if (headerValue !== undefined && String(headerValue).trim() !== '') {
    return res.status(400).json(PUBLIC_CONTEXT_REQUIRES_AUTH_BODY);
  }
  return next();
}

module.exports = { denyAuthorizationOnPublicTenantContext };