const { getJwtSecret } = require('@rsv360/shared');
const { extractBearerToken, verifyAccessToken } = require('../auth/jwt-verify');
const { queryDatabase } = require('../auth/refresh-token.service');
const { parseEntId } = require('./enterprise-id');
const {
  assertUserHasActiveMembership,
} = require('./enterprise-membership.service');

function isStaffMembershipOpsEnabled() {
  return String(process.env.AUTH_STAFF_MEMBERSHIP_OPS || '').toLowerCase() === 'true';
}

async function resolveBearerUser(req) {
  const token = extractBearerToken(req);
  if (!token) return null;

  const payload = verifyAccessToken(token, getJwtSecret());
  if (!payload) return null;

  const userId = payload.userId ?? payload.sub ?? payload.id;
  if (userId == null) return null;

  let rows = [];
  try {
    rows = await queryDatabase(
      'SELECT id, email, role, is_active, status FROM users WHERE id = $1',
      [Number(userId)],
    );
  } catch {
    rows = await queryDatabase('SELECT id, email, role FROM users WHERE id = $1', [
      Number(userId),
    ]).catch(() => []);
  }

  if (!rows?.length) return null;
  const row = rows[0];
  if (row.is_active === false || row.status === 'inactive' || row.status === 'disabled') {
    return null;
  }

  return {
    id: Number(row.id),
    email: String(row.email || ''),
    role: String(row.role || 'customer'),
    enterpriseId: payload.enterpriseId ?? payload.enterprise_id ?? null,
    enterpriseRole: payload.enterpriseRole ?? null,
  };
}

function isStaffGlobal(user) {
  if (!isStaffMembershipOpsEnabled()) return false;
  return String(user?.role || '').toLowerCase() === 'admin';
}

function isEnterpriseAdmin(user) {
  return String(user?.enterpriseRole || '').toLowerCase() === 'admin';
}

async function canManageEnterpriseMembers(user, enterprisePk) {
  if (!user) return false;
  if (isStaffGlobal(user)) return true;
  if (!isEnterpriseAdmin(user)) return false;
  const parsed = parseEntId(user.enterpriseId);
  if (!parsed.ok || parsed.enterprisePk !== enterprisePk) return false;
  return assertUserHasActiveMembership(user.id, enterprisePk);
}

async function canInviteEnterpriseMembers(user) {
  return isStaffGlobal(user);
}

module.exports = {
  resolveBearerUser,
  isStaffGlobal,
  isEnterpriseAdmin,
  canManageEnterpriseMembers,
  canInviteEnterpriseMembers,
  isStaffMembershipOpsEnabled,
};