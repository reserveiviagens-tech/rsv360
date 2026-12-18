/**
 * A3 / C36-ID-05 — fail-closed property scope for notification tenant routes.
 * Never default to property 1.
 */
function parsePositiveInt(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) return null;
  return id;
}

/** Session/tenant middleware must have set req.propertyId after ACL. */
function requireRequestPropertyScope(req, res) {
  const id = parsePositiveInt(req.propertyId);
  if (id === null) {
    res.status(403).json({
      success: false,
      error: 'Nenhuma propriedade no contexto',
      code: 'PROPERTY_CONTEXT_REQUIRED',
    });
    return null;
  }
  return id;
}

/** Internal/dispatch callers must pass an explicit propertyId — no silent 1. */
function requireExplicitPropertyId(raw, res) {
  const id = parsePositiveInt(raw);
  if (id === null) {
    res.status(400).json({
      success: false,
      error: 'propertyId é obrigatório',
      code: 'INVALID_PROPERTY_ID',
    });
    return null;
  }
  return id;
}

module.exports = {
  parsePositiveInt,
  requireRequestPropertyScope,
  requireExplicitPropertyId,
};
