const { getJwtSecret } = require('@rsv360/shared');
const { verifyAccessToken } = require('../auth/jwt-verify');
const { parseEntId } = require('./enterprise-id');
const { assertUserHasActiveMembership } = require('./enterprise-membership.service');

function readEnterpriseHintHeader(req) {
  const raw = req.header('X-Enterprise-Id') || req.header('x-enterprise-id');
  if (!raw || !String(raw).trim()) return null;
  return String(raw).trim();
}

function enterpriseHintConflictsWithClaim(hintRaw, claimCanonical) {
  if (!hintRaw) return false;
  const headerParsed = parseEntId(hintRaw);
  if (!headerParsed.ok) return true;
  return headerParsed.canonical !== claimCanonical;
}

/**
 * 4R-b — Bearer verified before membership; optional header only for mismatch rejection.
 * @param {string | null | undefined} bearerToken
 * @param {import('express').Request} req
 */
async function authorizeEnterpriseMembershipFromBearer(bearerToken, req) {
  const secret = getJwtSecret();

  if (typeof bearerToken !== 'string' || bearerToken.length === 0) {
    return { ok: false, status: 401, body: { error: 'unauthorized', message: 'Token ausente' } };
  }

  const payload = verifyAccessToken(bearerToken, secret);
  if (payload === null) {
    return { ok: false, status: 401, body: { error: 'unauthorized', message: 'Token inválido' } };
  }

  const userId = payload.userId ?? payload.sub ?? payload.id;
  const claimEnt = payload.enterpriseId ?? payload.enterprise_id ?? null;
  const parsed = parseEntId(claimEnt);
  if (!parsed.ok) {
    return { ok: false, status: 403, body: { error: 'no_tenant_context' } };
  }

  const hintRaw = readEnterpriseHintHeader(req);
  if (enterpriseHintConflictsWithClaim(hintRaw, parsed.canonical)) {
    return { ok: false, status: 403, body: { error: 'enterprise_header_mismatch' } };
  }

  let active;
  try {
    active = await assertUserHasActiveMembership(userId, parsed.enterprisePk);
  } catch {
    return { ok: false, status: 503, body: { error: 'membership_service_unavailable' } };
  }

  if (!active) {
    return { ok: false, status: 403, body: { error: 'membership_revoked' } };
  }

  return {
    ok: true,
    authorizedEnterpriseId: parsed.canonical,
    authorizedEnterprisePk: parsed.enterprisePk,
    authenticatedUserId: Number(userId),
    enterpriseRole: payload.enterpriseRole ?? null,
  };
}

module.exports = {
  authorizeEnterpriseMembershipFromBearer,
  readEnterpriseHintHeader,
  enterpriseHintConflictsWithClaim,
};