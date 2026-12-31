const { formatEntId } = require('./enterprise-id');

function queryDb() {
  return require('../auth/refresh-token.service').queryDatabase;
}

function isEnforcementEnabled() {
  return String(process.env.AUTH_ENTERPRISE_MEMBERSHIP_ENFORCEMENT || '').toLowerCase() === 'true';
}

function isMissingRelationError(err) {
  const code = err?.code;
  const msg = String(err?.message || '');
  return code === '42P01' || msg.includes('enterprise_users');
}

async function loadActiveEnterpriseMemberships(userId) {
  const rows = await queryDb()(
    `SELECT enterprise_id, role, status
     FROM enterprise_users
     WHERE user_id = $1 AND status = 'active' AND (revoked_at IS NULL)`,
    [Number(userId)],
  );
  return Array.isArray(rows) ? rows : [];
}

/**
 * Resolves tenant claim for login/refresh (4R-a).
 * @returns {Promise<
 *   | { ok: true, enterpriseId: string, enterprisePk: number, enterpriseRole: string }
 *   | { ok: false, code: string, status: number }
 * >}
 */
async function resolveLoginEnterpriseClaim(userId) {
  let memberships;
  try {
    memberships = await loadActiveEnterpriseMemberships(userId);
  } catch (err) {
    if (isMissingRelationError(err)) {
      if (isEnforcementEnabled()) {
        return { ok: false, code: 'membership_service_unavailable', status: 503 };
      }
      return { ok: true, enterpriseId: null, enterprisePk: null, enterpriseRole: null };
    }
    return { ok: false, code: 'membership_service_unavailable', status: 503 };
  }

  if (memberships.length === 0) {
    if (isEnforcementEnabled()) {
      return { ok: false, code: 'no_tenant_membership', status: 403 };
    }
    return { ok: true, enterpriseId: null, enterprisePk: null, enterpriseRole: null };
  }

  if (memberships.length > 1) {
    return { ok: false, code: 'ambiguous_membership', status: 403 };
  }

  const row = memberships[0];
  const enterpriseId = formatEntId(row.enterprise_id);
  if (!enterpriseId) {
    return { ok: false, code: 'invalid_membership_row', status: 500 };
  }

  return {
    ok: true,
    enterpriseId,
    enterprisePk: Number(row.enterprise_id),
    enterpriseRole: String(row.role || 'viewer'),
  };
}

async function assertUserHasActiveMembership(userId, enterprisePk) {
  const rows = await queryDb()(
    `SELECT 1 FROM enterprise_users
     WHERE user_id = $1 AND enterprise_id = $2 AND status = 'active' AND revoked_at IS NULL
     LIMIT 1`,
    [Number(userId), Number(enterprisePk)],
  );
  return Array.isArray(rows) && rows.length > 0;
}

async function enterpriseExists(enterprisePk) {
  const rows = await queryDb()('SELECT id FROM enterprises WHERE id = $1 LIMIT 1', [
    Number(enterprisePk),
  ]);
  return Array.isArray(rows) && rows.length > 0;
}

module.exports = {
  isEnforcementEnabled,
  loadActiveEnterpriseMemberships,
  resolveLoginEnterpriseClaim,
  assertUserHasActiveMembership,
  enterpriseExists,
};