/** Middleware Express — enterprise hint only; no silent default when PG5 SQL tenancy is active. */
function enterpriseContextMiddleware(req, _res, next) {
  const header = req.header('X-Enterprise-Id') || req.header('x-enterprise-id');
  const query = req.query?.enterpriseId ?? req.query?.enterprise_id;
  const pathMatch = (req.path || req.url || '').match(/^\/e\/([^/]+)/);

  const fromQuery = Array.isArray(query) ? query[0] : query;
  const resolved = String(
    (pathMatch && pathMatch[1]) ||
      (typeof fromQuery === 'string' && fromQuery.trim()) ||
      (header && header.trim()) ||
      '',
  ).trim();

  if (resolved) {
    req.enterpriseId = resolved;
  } else if (process.env.MULTI_PROPERTY_USE_DB !== 'true') {
    req.enterpriseId = 'ent_1';
  }

  next();
}

module.exports = { enterpriseContextMiddleware };