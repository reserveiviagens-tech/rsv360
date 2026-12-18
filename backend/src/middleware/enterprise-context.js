/**
 * PACR A4 — bind enterprise context to the JWT claim.
 *
 * Header / query / path may REQUEST an enterprise, but they are never authority.
 * Requested value is accepted only when it equals `req.user.enterpriseId`.
 * Missing identity on a requested enterprise → 401.
 * Mismatch or missing claim → 403.
 * Never defaults to `ent_1`.
 */
const ENT_PATTERN = /^ent_[A-Za-z0-9_-]{1,64}$/;
const UUID_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

function isWellFormedExternalKey(candidate) {
  if (typeof candidate !== 'string') return false;
  if (candidate.length === 0) return false;
  if (candidate.trim() !== candidate) return false;
  return ENT_PATTERN.test(candidate) || UUID_PATTERN.test(candidate);
}

function normalizeClaim(raw) {
  if (typeof raw === 'string') {
    return isWellFormedExternalKey(raw) ? raw : null;
  }
  if (typeof raw === 'number' && Number.isInteger(raw) && Number.isSafeInteger(raw) && raw > 0) {
    const key = `ent_${raw}`;
    return isWellFormedExternalKey(key) ? key : null;
  }
  return null;
}

function readRequested(req) {
  const header = req.header('X-Enterprise-Id') || req.header('x-enterprise-id');
  const query = req.query?.enterpriseId ?? req.query?.enterprise_id;
  const pathMatch = (req.path || req.url || '').match(/^\/e\/([^/]+)/);
  const fromQuery = Array.isArray(query) ? query[0] : query;
  const raw =
    (pathMatch && pathMatch[1]) ||
    (typeof fromQuery === 'string' && fromQuery.trim()) ||
    (header && String(header).trim()) ||
    '';
  const requested = String(raw).trim();
  return requested.length > 0 ? requested : null;
}

function hasAuthenticatedUser(req) {
  const id = req.user?.id;
  if (typeof id === 'number' && Number.isInteger(id) && id > 0) return true;
  if (typeof id === 'string' && /^\d+$/.test(id) && Number(id) > 0) return true;
  return false;
}

function enterpriseContextMiddleware(req, res, next) {
  const claim = normalizeClaim(req.user?.enterpriseId);
  const requested = readRequested(req);

  if (requested) {
    if (!hasAuthenticatedUser(req)) {
      return res.status(401).json({
        error: 'Identidade ausente',
        code: 'UNAUTHENTICATED',
      });
    }
    if (!claim) {
      return res.status(403).json({
        error: 'Claim enterprise ausente',
        code: 'ENTERPRISE_CLAIM_MISSING',
      });
    }
    if (!isWellFormedExternalKey(requested) || requested !== claim) {
      return res.status(403).json({
        error: 'Enterprise não autorizado',
        code: 'ENTERPRISE_MISMATCH',
      });
    }
  }

  if (claim) {
    req.enterpriseId = claim;
  }

  return next();
}

module.exports = { enterpriseContextMiddleware };
