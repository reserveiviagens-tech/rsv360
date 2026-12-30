const express = require('express');
const { requireEnterpriseMembership } = require('../../../middleware/require-enterprise-membership');
const { buildPublicTenantContextHintResponse } = require('./tenant-context.service');
const { denyAuthorizationOnPublicTenantContext } = require('./deny-authorization-on-public-context');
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
router.get(
  '/context/public',
  tenantContextPublicLimiter,
  denyAuthorizationOnPublicTenantContext,
  (req, res) => {
    const enterpriseHintRaw = readEnterpriseHintHeader(req);
    const outcome = buildPublicTenantContextHintResponse(enterpriseHintRaw);
    return res.status(outcome.status).json(outcome.body);
  },
);

module.exports = { tenantRouter: router };