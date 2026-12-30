const express = require('express');
const { getJwtSecret } = require('@rsv360/shared');
const { extractBearerToken, verifyAccessToken } = require('../auth/jwt-verify');
const { parseEntId } = require('../tenancy/enterprise-id');
const { requireEnterpriseMembership } = require('../../../middleware/require-enterprise-membership');

const router = express.Router();

/** GET /api/v1/tenant/context — tenant operacional (JWT + membership 4R-b). */
router.get('/context', requireEnterpriseMembership(), (req, res) => {
  return res.json({
    enterpriseId: req.authorizedEnterpriseId,
    propertyId: req.propertyId ?? null,
    authenticated: true,
    enterpriseRole: req.enterpriseRole ?? null,
  });
});

/** Anonymous probe — no operational tenant (no ent_1 spoof). */
router.get('/context/public', (req, res) => {
  const token = extractBearerToken(req);
  if (token) {
    const payload = verifyAccessToken(token, getJwtSecret());
    if (payload) {
      return res.status(400).json({
        error: 'use_authenticated_context',
        message: 'Use GET /api/v1/tenant/context com o mesmo Bearer',
      });
    }
  }

  const header =
    req.header('X-Enterprise-Id') ||
    req.header('x-enterprise-id') ||
    req.enterpriseId;
  if (header && String(header).trim()) {
    const parsed = parseEntId(String(header).trim());
    if (!parsed.ok) {
      return res.status(400).json({ error: 'invalid_enterprise_id' });
    }
    return res.json({
      authenticated: false,
      hintEnterpriseId: parsed.canonical,
      authoritative: false,
    });
  }

  return res.json({ authenticated: false, authoritative: false });
});

module.exports = { tenantRouter: router };