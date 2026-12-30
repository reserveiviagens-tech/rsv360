const express = require('express');
const { extractBearerToken } = require('../auth/jwt-verify');
const { requireEnterpriseMembership } = require('../../../middleware/require-enterprise-membership');
const { buildPublicTenantContextResponse } = require('./tenant-context.service');
const {
  tenantContextAuthLimiter,
  tenantContextPublicLimiter,
} = require('./tenant-rate-limit');
const { readEnterpriseHintHeader } = require('../tenancy/authorize-enterprise-membership');

const router = express.Router();

/** GET /api/v1/tenant/context — tenant operacional (JWT + membership 4R-b). */
router.get(
  '/context',
  tenantContextAuthLimiter,
  requireEnterpriseMembership(),
  (req, res) => {
    return res.json({
      enterpriseId: req.authorizedEnterpriseId,
      propertyId: req.propertyId ?? null,
      authenticated: true,
      enterpriseRole: req.enterpriseRole ?? null,
    });
  },
);

/** Anonymous probe — no operational tenant (no ent_1 spoof). */
router.get('/context/public', tenantContextPublicLimiter, (req, res) => {
  const bearerToken = extractBearerToken(req);
  const enterpriseHintRaw = readEnterpriseHintHeader(req);
  const outcome = buildPublicTenantContextResponse(bearerToken, enterpriseHintRaw);
  return res.status(outcome.status).json(outcome.body);
});

module.exports = { tenantRouter: router };