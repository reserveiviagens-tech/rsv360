const { queryDatabase } = require('../auth/refresh-token.service');
const { parseEntId } = require('../tenancy/enterprise-id');
const { enterpriseExists } = require('../tenancy/enterprise-membership.service');

const ALLOWED_ROLES = new Set(['owner', 'admin', 'manager', 'viewer']);
const ALLOWED_STATUS = new Set(['active', 'inactive', 'suspended', 'revoked']);

function parseEnterpriseParam(entParam) {
  return parseEntId(String(entParam || '').trim());
}

async function listMembers(enterprisePk) {
  return queryDatabase(
    `SELECT user_id, role, status, created_at, updated_at, revoked_at
     FROM enterprise_users
     WHERE enterprise_id = $1
     ORDER BY user_id ASC`,
    [Number(enterprisePk)],
  );
}

async function addMember(enterprisePk, body) {
  const userId = Number(body.user_id);
  const role = String(body.role || '').toLowerCase();
  const status = String(body.status || 'active').toLowerCase();

  if (!Number.isSafeInteger(userId) || userId < 1) {
    return { error: 'validation', status: 400, details: 'user_id' };
  }
  if (!ALLOWED_ROLES.has(role)) {
    return { error: 'validation', status: 400, details: 'role' };
  }
  if (!ALLOWED_STATUS.has(status)) {
    return { error: 'validation', status: 400, details: 'status' };
  }

  if (!(await enterpriseExists(enterprisePk))) {
    return { error: 'not_found', status: 404 };
  }

  const users = await queryDatabase('SELECT id FROM users WHERE id = $1', [userId]);
  if (!users?.length) {
    return { error: 'user_not_found', status: 404 };
  }

  try {
    const rows = await queryDatabase(
      `INSERT INTO enterprise_users (user_id, enterprise_id, role, status)
       VALUES ($1, $2, $3, $4)
       RETURNING user_id, enterprise_id, role, status, created_at`,
      [userId, Number(enterprisePk), role, status],
    );
    console.info(
      JSON.stringify({
        event: 'EnterpriseMemberAdded',
        enterpriseId: `ent_${enterprisePk}`,
        targetUserId: userId,
        role,
      }),
    );
    return { ok: true, status: 201, member: rows[0] };
  } catch (err) {
    if (String(err.message).includes('unique') || err.code === '23505') {
      return { error: 'conflict', status: 409 };
    }
    throw err;
  }
}

async function patchMember(enterprisePk, targetUserId, body) {
  const updates = [];
  const params = [];
  let idx = 1;

  if (body.role != null) {
    const role = String(body.role).toLowerCase();
    if (!ALLOWED_ROLES.has(role)) {
      return { error: 'validation', status: 400, details: 'role' };
    }
    updates.push(`role = $${idx++}`);
    params.push(role);
  }

  if (body.status != null) {
    const status = String(body.status).toLowerCase();
    if (!ALLOWED_STATUS.has(status)) {
      return { error: 'validation', status: 400, details: 'status' };
    }
    updates.push(`status = $${idx++}`);
    params.push(status);
    if (status === 'revoked') {
      updates.push(`revoked_at = CURRENT_TIMESTAMP`);
    } else {
      updates.push(`revoked_at = NULL`);
    }
  }

  if (updates.length === 0) {
    return { error: 'validation', status: 400, details: 'empty' };
  }

  updates.push(`updated_at = CURRENT_TIMESTAMP`);
  params.push(Number(targetUserId), Number(enterprisePk));

  const rows = await queryDatabase(
    `UPDATE enterprise_users SET ${updates.join(', ')}
     WHERE user_id = $${idx++} AND enterprise_id = $${idx}
     RETURNING user_id, enterprise_id, role, status, revoked_at`,
    params,
  );

  if (!rows?.length) {
    return { error: 'not_found', status: 404 };
  }

  const { revokeAllUserTokens } = require('../auth/refresh-token.service');
  if (body.status === 'revoked') {
    await revokeAllUserTokens(Number(targetUserId), 'Enterprise membership revoked');
  }

  console.info(
    JSON.stringify({
      event: 'EnterpriseMemberPatched',
      enterpriseId: `ent_${enterprisePk}`,
      targetUserId: Number(targetUserId),
    }),
  );

  return { ok: true, status: 200, member: rows[0] };
}

async function deleteMember(enterprisePk, targetUserId) {
  return patchMember(enterprisePk, targetUserId, { status: 'revoked' });
}

module.exports = {
  parseEnterpriseParam,
  listMembers,
  addMember,
  patchMember,
  deleteMember,
};