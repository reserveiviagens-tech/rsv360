const express = require('express');
const { extractBearerToken } = require('../auth/jwt-verify');

const router = express.Router();

/** GET /api/v1/tenant/context — tenant ativo (JWT claim via middleware; nunca ent_1 inventado). */
router.get('/context', (req, res) => {
  const enterpriseId = req.enterpriseId ?? null;
  const token = extractBearerToken(req);

  return res.json({
    enterpriseId,
    propertyId: req.propertyId ?? null,
    authenticated: Boolean(token),
  });
});

module.exports = { tenantRouter: router };
