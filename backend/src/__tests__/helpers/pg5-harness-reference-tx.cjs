/**
 * Reference transactional password ops (P03 fluxos v2) — harness only, not production.
 */
const crypto = require('crypto');

function mapTxError(err) {
  if (!err || typeof err !== 'object') return { status: 503, detail: 'db_unavailable' };
  if (err.code === '55P03') return { status: 503, detail: 'lock_timeout' };
  if (err.code === '40P01') return { status: 503, detail: 'deadlock' };
  if (err.code === 'P0001') return { status: 503, detail: 'injected_fault' };
  return { status: 503, detail: 'db_unavailable' };
}

async function query(client, text, params) {
  return client.query(text, params);
}

async function applyFaultLocals(client, locals) {
  if (!locals) return;
  for (const [key, value] of Object.entries(locals)) {
    await client.query(`SELECT set_config($1, $2, true)`, [key, String(value)]);
  }
}

async function audit(client, event, userId) {
  await query(client, `INSERT INTO pg5_harness_audit (event, user_id) VALUES ($1, $2)`, [
    event,
    userId,
  ]);
}

async function revokeChallenges(client, userId) {
  await query(
    client,
    `UPDATE login_2fa_challenges SET consumed_at = CURRENT_TIMESTAMP
     WHERE user_id = $1 AND consumed_at IS NULL`,
    [userId],
  );
}

async function revokeRefresh(client, userId) {
  await query(
    client,
    `UPDATE refresh_tokens SET revoked_at = CURRENT_TIMESTAMP, revoked_reason = $2
     WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId, 'password_harness'],
  );
}

async function invalidateOtherResetTokens(client, userId, keepId) {
  await query(
    client,
    `UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP
     WHERE user_id = $1 AND used_at IS NULL AND id <> $2`,
    [userId, keepId],
  );
}

/**
 * @param {import('pg').Pool} pool
 * @param {{ tokenRowId: number, userId: number, newHash: string, mode?: 'reference'|'legacy_no_token_null'|'legacy_no_tx' }} opts
 */
async function resetPasswordReference(pool, opts) {
  const { tokenRowId, userId, newHash, mode = 'reference', faultLocals = null } = opts;
  if (mode === 'legacy_no_tx') {
    const pre = await pool.query(
      `SELECT id, user_id FROM password_reset_tokens WHERE id = $1 AND used_at IS NULL`,
      [tokenRowId],
    );
    if (!pre.rows.length) return { ok: false, status: 401 };
    await pool.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [newHash, userId]);
    await pool.query(`UPDATE password_reset_tokens SET used_at = now() WHERE id = $1`, [tokenRowId]);
    return { ok: true, status: 200 };
  }

  const client = await pool.connect();
  const before = await pool.query(`SELECT password_hash FROM users WHERE id = $1`, [userId]);
  try {
    await client.query('BEGIN');
    await client.query(`SET LOCAL lock_timeout = '2s'`);
    await client.query(`SET LOCAL statement_timeout = '10s'`);
    await client.query(`SELECT pg_advisory_xact_lock(706, $1)`, [userId]);

    const users = await query(
      client,
      `SELECT * FROM users WHERE id = $1 FOR NO KEY UPDATE`,
      [userId],
    );
    if (!users.rows.length || users.rows[0].is_active === false) {
      await client.query('ROLLBACK');
      return { ok: false, status: 401 };
    }

    const tok = await query(
      client,
      `SELECT id FROM password_reset_tokens
       WHERE id = $1 AND user_id = $2 AND used_at IS NULL AND expires_at > now()
       FOR UPDATE`,
      [tokenRowId, userId],
    );
    if (!tok.rows.length) {
      await client.query('ROLLBACK');
      return { ok: false, status: 401 };
    }

    await applyFaultLocals(client, faultLocals?.beforePassword);
    const col = users.rows[0].password_hash !== undefined ? 'password_hash' : 'password';
    const upd = await query(client, `UPDATE users SET ${col} = $1 WHERE id = $2`, [newHash, userId]);
    if (upd.rowCount !== 1) {
      await client.query('ROLLBACK');
      return { ok: false, status: 401 };
    }
    await query(client, `UPDATE users SET password_changed_at = CURRENT_TIMESTAMP WHERE id = $1`, [
      userId,
    ]);

    await applyFaultLocals(client, faultLocals?.beforeTokenConsume);
    const consumeSql =
      mode === 'legacy_no_token_null'
        ? `UPDATE password_reset_tokens SET used_at = now() WHERE id = $1 RETURNING id`
        : `UPDATE password_reset_tokens SET used_at = now() WHERE id = $1 AND used_at IS NULL RETURNING id`;
    const consumed = await query(client, consumeSql, [tokenRowId]);
    if (consumed.rowCount !== 1) {
      await client.query('ROLLBACK');
      return { ok: false, status: 503 };
    }

    await invalidateOtherResetTokens(client, userId, tokenRowId);
    await applyFaultLocals(client, faultLocals?.beforeChallenges);
    await revokeChallenges(client, userId);
    await applyFaultLocals(client, faultLocals?.beforeRefresh);
    await revokeRefresh(client, userId);
    await applyFaultLocals(client, faultLocals?.beforeAudit);
    await audit(client, 'PasswordResetSucceeded', userId);
    await client.query('COMMIT');
    return { ok: true, status: 200 };
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    const mapped = mapTxError(e);
    const after = await pool.query(`SELECT password_hash FROM users WHERE id = $1`, [userId]);
    const hashUnchanged = after.rows[0]?.password_hash === before.rows[0]?.password_hash;
    return { ok: false, status: mapped.status, detail: mapped.detail, hashUnchanged };
  } finally {
    client.release();
  }
}

/**
 * @param {import('pg').Pool} pool
 * @param {{ userId: number, email: string, verifiedHash: string, newHash: string }} opts
 */
async function changePasswordReference(pool, opts) {
  const { userId, email, verifiedHash, newHash, faultLocals = null } = opts;
  const client = await pool.connect();
  const before = await pool.query(`SELECT password_hash FROM users WHERE id = $1`, [userId]);
  try {
    await client.query('BEGIN');
    await client.query(`SET LOCAL lock_timeout = '2s'`);
    await client.query(`SELECT pg_advisory_xact_lock(706, $1)`, [userId]);
    const users = await query(
      client,
      `SELECT * FROM users WHERE id = $1 FOR NO KEY UPDATE`,
      [userId],
    );
    const row = users.rows[0];
    if (
      !row ||
      String(row.email).toLowerCase() !== email.toLowerCase() ||
      row.password_hash !== verifiedHash ||
      row.is_active === false
    ) {
      await client.query('ROLLBACK');
      return { ok: false, status: 401 };
    }
    await applyFaultLocals(client, faultLocals?.beforePassword);
    const upd = await query(
      client,
      `UPDATE users SET password_hash = $1 WHERE id = $2`,
      [newHash, userId],
    );
    if (upd.rowCount !== 1) {
      await client.query('ROLLBACK');
      return { ok: false, status: 401 };
    }
    await query(client, `UPDATE users SET password_changed_at = CURRENT_TIMESTAMP WHERE id = $1`, [
      userId,
    ]);
    await query(
      client,
      `UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP
       WHERE user_id = $1 AND used_at IS NULL`,
      [userId],
    );
    await applyFaultLocals(client, faultLocals?.beforeChallenges);
    await revokeChallenges(client, userId);
    await applyFaultLocals(client, faultLocals?.beforeRefresh);
    await revokeRefresh(client, userId);
    await applyFaultLocals(client, faultLocals?.beforeAudit);
    await audit(client, 'PasswordChanged', userId);
    await client.query('COMMIT');
    return { ok: true, status: 200 };
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    const mapped = mapTxError(e);
    const after = await pool.query(`SELECT password_hash FROM users WHERE id = $1`, [userId]);
    return {
      ok: false,
      status: mapped.status,
      detail: mapped.detail,
      hashUnchanged: after.rows[0]?.password_hash === before.rows[0]?.password_hash,
    };
  } finally {
    client.release();
  }
}

function hashToken(plain) {
  return crypto.createHash('sha256').update(plain).digest('hex');
}

/** R2 reference: atomic refresh rotate consume */
async function rotateRefreshReference(client, tokenId, userId) {
  const row = await query(
    client,
    `UPDATE refresh_tokens SET revoked_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
     RETURNING id`,
    [tokenId, userId],
  );
  if (row.rowCount !== 1) return { ok: false, status: 401 };
  return { ok: true, status: 200 };
}

async function rotateRefreshLegacy(client, tokenId, userId) {
  const row = await query(
    client,
    `UPDATE refresh_tokens SET revoked_at = CURRENT_TIMESTAMP WHERE id = $1 AND user_id = $2 RETURNING id`,
    [tokenId, userId],
  );
  if (row.rowCount !== 1) return { ok: false, status: 401 };
  await query(client, `INSERT INTO refresh_tokens (user_id, token_hash) VALUES ($1, $2)`, [
    userId,
    'synthetic-new-refresh',
  ]);
  return { ok: true, status: 200 };
}

/** R3 reference: challenge consume before tokens */
async function consumeChallengeReference(client, challengeId) {
  const row = await query(
    client,
    `UPDATE login_2fa_challenges SET consumed_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND consumed_at IS NULL AND expires_at > CURRENT_TIMESTAMP
     RETURNING user_id`,
    [challengeId],
  );
  if (row.rowCount !== 1) return { ok: false, status: 401 };
  return { ok: true, userId: row.rows[0].user_id };
}

module.exports = {
  resetPasswordReference,
  changePasswordReference,
  rotateRefreshReference,
  rotateRefreshLegacy,
  consumeChallengeReference,
  hashToken,
  mapTxError,
};