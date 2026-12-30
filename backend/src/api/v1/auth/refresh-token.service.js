const { getJwtSecret, getJwtRefreshSecret } = require('@rsv360/shared');
const crypto = require('crypto');
const { Pool } = require('pg');
const { signJwt } = require('./jwt-verify');
const {
  signAccessTokenBound,
  verifyDpopProofForTokenEndpoint,
  parseDeviceInfo,
  extractDpopJktFromDeviceInfo,
  mergeDpopJktIntoDeviceInfo,
} = require('./dpop.service');

let pool = null;

function getPool() {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) {
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    pool.on('error', () => {
      /* idle client errors during test teardown */
    });
  }
  return pool;
}

/** Test-only: close singleton pool (MF-C). No-op in production callers outside tests. */
async function endPoolForTests() {
  if (pool) {
    const closing = pool;
    pool = null;
    await closing.end();
  }
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function generateTokenFamily() {
  return crypto.randomBytes(16).toString('hex');
}

async function queryDatabase(sql, params = []) {
  const db = getPool();
  if (!db) return null;
  const result = await db.query(sql, params);
  return result.rows;
}

/**
 * @param {number|string} userId
 * @param {object|string|null} deviceInfo
 * @param {string|null} ipAddress
 * @param {string|null} userAgent
 * @param {{ dpopJkt?: string | null }} [options]
 */
async function createRefreshToken(userId, deviceInfo, ipAddress, userAgent, options = {}) {
  const refreshSecret = getJwtRefreshSecret();
  const tokenFamily = generateTokenFamily();
  const tokenHash = hashToken(crypto.randomBytes(32).toString('hex'));
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 30);

  const jwtRefreshToken = signJwt(
    { userId, tokenFamily, type: 'refresh' },
    refreshSecret,
    60 * 60 * 24 * 30
  );

  const merged = Object.prototype.hasOwnProperty.call(options, 'dpopJkt')
    ? mergeDpopJktIntoDeviceInfo(deviceInfo, options.dpopJkt)
    : parseDeviceInfo(deviceInfo);

  await module.exports.queryDatabase(
    `INSERT INTO refresh_tokens
     (user_id, token_hash, token_family, device_info, ip_address, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      userId,
      tokenHash,
      tokenFamily,
      merged ? JSON.stringify(merged) : null,
      ipAddress || null,
      userAgent || null,
      expiresAt.toISOString(),
    ]
  );

  return { refreshToken: jwtRefreshToken, tokenFamily, expiresAt };
}

async function revokeRefreshToken(tokenId, reason) {
  await module.exports.queryDatabase(
    `UPDATE refresh_tokens
     SET revoked_at = CURRENT_TIMESTAMP, revoked_reason = $1
     WHERE id = $2`,
    [reason || 'Revogado', tokenId]
  );
}

async function revokeTokenFamily(tokenFamily, reason) {
  await module.exports.queryDatabase(
    `UPDATE refresh_tokens
     SET revoked_at = CURRENT_TIMESTAMP, revoked_reason = $1
     WHERE token_family = $2 AND revoked_at IS NULL`,
    [reason || 'Token family revogado', tokenFamily]
  );
}

function isUserActive(user) {
  if (user.status != null) {
    return user.status === 'active';
  }
  if (user.is_active != null) {
    return user.is_active === true;
  }
  return true;
}

async function verifyAndRotateRefreshToken(refreshToken, ipAddress, userAgent, req) {
  const db = getPool();
  if (!db) return null;

  const refreshSecret = getJwtRefreshSecret();
  const accessSecret = getJwtSecret();

  const { verifyRefreshToken } = require('./jwt-verify');
  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken, refreshSecret);
  } catch {
    return null;
  }
  if (!decoded || decoded.type !== 'refresh') return null;

  const tokenFamily = decoded.tokenFamily;
  const userId = decoded.userId;
  if (!tokenFamily || !userId) return null;

  const tokens = await module.exports.queryDatabase(
    `SELECT * FROM refresh_tokens
     WHERE token_family = $1 AND user_id = $2 AND revoked_at IS NULL`,
    [tokenFamily, userId]
  );

  if (!tokens || tokens.length === 0) {
    await revokeTokenFamily(tokenFamily, 'Token family revogado por possível reutilização');
    return null;
  }

  const token = tokens[0];
  if (new Date(token.expires_at) < new Date()) {
    await revokeRefreshToken(token.id, 'Token expirado');
    return null;
  }

  const users = await module.exports.queryDatabase(`SELECT * FROM users WHERE id = $1`, [userId]);
  if (!users || users.length === 0) return null;

  const user = users[0];
  if (!isUserActive(user)) return null;

  // PR-10b — 2B-lite: deny rotation (no UPDATE) when both IP and UA are unknown
  const {
    isStepUpEnabled,
    loadActiveFingerprints,
    isAlienClient,
    stepUpReasons,
    logStepUp,
  } = require('./step-up.service');
  if (isStepUpEnabled()) {
    const fingerprints = await loadActiveFingerprints(userId);
    if (isAlienClient(ipAddress, userAgent, fingerprints)) {
      logStepUp(userId, stepUpReasons(ipAddress, userAgent, fingerprints));
      return null;
    }
  }

  // PR-10c-b — family DPoP bind (device_info.dpop_jkt). Single proof verify (avoid jti replay).
  const boundJkt = extractDpopJktFromDeviceInfo(token.device_info);
  const proof = req
    ? await verifyDpopProofForTokenEndpoint(req)
    : { ok: false, error: 'missing_dpop' };

  if (boundJkt) {
    if (!proof.ok || proof.jkt !== boundJkt) {
      if (proof.ok && proof.jkt !== boundJkt) {
        await revokeTokenFamily(tokenFamily, 'DPoP family jkt mismatch — possível reutilização');
      }
      return null;
    }
  }

  const dpopJkt = proof.ok ? proof.jkt : boundJkt || null;

  await revokeRefreshToken(token.id, 'Rotação de token');
  const newRefresh = await createRefreshToken(
    userId,
    token.device_info,
    ipAddress,
    userAgent,
    { dpopJkt },
  );

  const { resolveLoginEnterpriseClaim } = require('../tenancy/enterprise-membership.service');
  const tenant = await resolveLoginEnterpriseClaim(user.id);
  if (!tenant.ok) {
    await revokeRefreshToken(token.id, `Refresh blocked: ${tenant.code}`);
    return null;
  }

  const refreshClaims = {
    userId: user.id,
    email: user.email,
    role: user.role,
  };
  if (tenant.enterpriseId) {
    refreshClaims.enterpriseId = tenant.enterpriseId;
    refreshClaims.enterpriseRole = tenant.enterpriseRole;
  }

  const newAccessToken = await signAccessTokenBound(
    refreshClaims,
    accessSecret,
    900,
    req,
    { dpopJkt: proof.ok ? proof.jkt : null },
  );

  return {
    newAccessToken,
    newRefreshToken: newRefresh.refreshToken,
    user,
  };
}

async function revokeAllUserTokens(userId, reason) {
  await module.exports.queryDatabase(
    `UPDATE refresh_tokens
     SET revoked_at = CURRENT_TIMESTAMP, revoked_reason = $1
     WHERE user_id = $2 AND revoked_at IS NULL`,
    [reason || 'Logout do usuário', userId]
  );
}

/**
 * PR-10a — fail-closed ownership of the refresh session to preserve.
 * Valid JWT refresh + same userId as access + active non-expired DB row.
 * @returns {{ tokenFamily: string } | null}
 */
async function assertActiveRefreshOwnership(refreshToken, userId) {
  if (!refreshToken || userId == null || userId === '') return null;

  const refreshSecret = getJwtRefreshSecret();
  const { verifyRefreshToken } = require('./jwt-verify');
  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken, refreshSecret);
  } catch {
    return null;
  }
  if (!decoded || decoded.type !== 'refresh') return null;

  const tokenUserId = decoded.userId ?? decoded.sub ?? decoded.id;
  if (tokenUserId == null || String(tokenUserId) !== String(userId)) return null;

  const tokenFamily = decoded.tokenFamily;
  if (!tokenFamily) return null;

  const tokens = await module.exports.queryDatabase(
    `SELECT id, expires_at FROM refresh_tokens
     WHERE token_family = $1 AND user_id = $2 AND revoked_at IS NULL`,
    [tokenFamily, userId]
  );
  if (!tokens || tokens.length === 0) return null;

  if (new Date(tokens[0].expires_at) < new Date()) return null;

  return { tokenFamily };
}

/**
 * PR-10a — revoke all active refresh rows for user except keepTokenFamily.
 * @returns {Promise<number>} sessions revoked
 */
async function revokeOtherUserTokens(userId, keepTokenFamily, reason) {
  if (!keepTokenFamily) return 0;

  const rows = await module.exports.queryDatabase(
    `UPDATE refresh_tokens
     SET revoked_at = CURRENT_TIMESTAMP, revoked_reason = $1
     WHERE user_id = $2 AND revoked_at IS NULL AND token_family <> $3
     RETURNING id`,
    [reason || 'Logout de outros dispositivos', userId, keepTokenFamily]
  );
  return rows ? rows.length : 0;
}

async function revokeRefreshTokenByJwt(refreshToken, reason) {
  if (!refreshToken) return false;

  const refreshSecret = getJwtRefreshSecret();
  const { verifyRefreshToken } = require('./jwt-verify');
  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken, refreshSecret);
  } catch {
    return false;
  }

  if (!decoded?.tokenFamily) return false;
  await revokeTokenFamily(decoded.tokenFamily, reason || 'Logout do usuário');
  return true;
}

function isDbRefreshEnabled() {
  return Boolean(process.env.DATABASE_URL);
}

/**
 * Run a callback inside a single DB transaction (row locks via FOR UPDATE in caller).
 * Returns null when pool/DATABASE_URL is unavailable.
 * On failure after BEGIN: ROLLBACK when possible; release(err) discards broken clients from the pool.
 * COMMIT failure may be indeterminate on the wire (server ack lost). Integration RL-ATOMIC-14
 * covers only COMMIT rejected before the server processes the command, not a lost ack after commit.
 */
async function withDatabaseTransaction(operation) {
  const db = getPool();
  if (!db) return null;

  let client;
  let clientReleased = false;
  const releaseClient = (err) => {
    if (clientReleased || !client) return;
    clientReleased = true;
    client.release(err);
  };

  try {
    client = await db.connect();
  } catch (connectError) {
    throw connectError;
  }

  try {
    await client.query('BEGIN');
    const query = async (sql, params = []) => (await client.query(sql, params)).rows;
    const result = await operation(query);
    try {
      await client.query('COMMIT');
    } catch (commitError) {
      console.error('[AUTH] rate-limit COMMIT indeterminate (may have persisted):', commitError.message);
      try {
        await client.query('ROLLBACK');
      } catch (rollbackAfterCommitErr) {
        releaseClient(rollbackAfterCommitErr);
        throw commitError;
      }
      releaseClient(commitError);
      throw commitError;
    }
    releaseClient();
    return result;
  } catch (error) {
    if (!clientReleased) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        releaseClient(rollbackError);
        throw error;
      }
      releaseClient(error);
    }
    throw error;
  }
}

/** Serialize MFA state changes for one user across backend processes. */
async function withUserMfaTransaction(userId, operation) {
  const db = getPool();
  if (!db) throw new Error('Database unavailable');
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(706, $1::integer)', [userId]);
    const query = async (sql, params = []) => (await client.query(sql, params)).rows;
    const result = await operation(query);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Preserve the original error.
    }
    throw error;
  } finally {
    client.release();
  }
}

async function revokeUserMfaEnrollmentTokens(userId) {
  return withUserMfaTransaction(userId, async (query) => {
    const tables = await query("SELECT to_regclass('login_2fa_challenges') AS challenges");
    // Environments without MFA tables cannot register enrollment tokens.
    if (!tables[0]?.challenges) return;
    await query(
      `UPDATE login_2fa_challenges
          SET consumed_at = CURRENT_TIMESTAMP
        WHERE user_id = $1
          AND temp_token_hash LIKE 'mfa-enrollment:%'
          AND consumed_at IS NULL`,
      [userId]
    );
  });
}

module.exports = {
  getPool,
  endPoolForTests,
  withDatabaseTransaction,
  withUserMfaTransaction,
  revokeUserMfaEnrollmentTokens,
  isDbRefreshEnabled,
  verifyAndRotateRefreshToken,
  createRefreshToken,
  queryDatabase,
  revokeAllUserTokens,
  revokeOtherUserTokens,
  assertActiveRefreshOwnership,
  revokeRefreshTokenByJwt,
  revokeTokenFamily,
};
