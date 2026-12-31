const rateLimit = require('express-rate-limit');

function tenantRouteIpKey(req) {
  const { getClientIp } = require('../auth/rate-limit.service');
  return getClientIp(req);
}

/** CodeQL js/missing-rate-limiting — IP guard on tenant context (membership probes). */
const tenantContextAuthLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 60 : 300,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false, keyGeneratorIpFallback: false },
  keyGenerator: tenantRouteIpKey,
  handler: (_req, res) => {
    res.status(429).json({ error: 'too_many_requests' });
  },
});

const tenantContextPublicLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 120 : 600,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false, keyGeneratorIpFallback: false },
  keyGenerator: tenantRouteIpKey,
  handler: (_req, res) => {
    res.status(429).json({ error: 'too_many_requests' });
  },
});

module.exports = {
  tenantContextAuthLimiter,
  tenantContextPublicLimiter,
};