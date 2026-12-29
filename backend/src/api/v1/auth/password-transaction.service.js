/**
 * P06-A — atomic password change / reset (P03 fluxos v2 + auth_epoch).
 */
const { getPool } = require('./refresh-token.service');
const { insertPasswordAuditTx } = require('./password-audit');

const ADVISORY_PASSWORD_NS = 706;

/** Transport / session loss during COMMIT — outcome indeterminate (MF-B). */
function isCommitOutcomeUnknown(err) {
  if (!err || typeof err !== 'object') return false;
  const code = err.code;
  if (
    code === 'ECONNRESET' ||
    code === 'ECONNREFUSED' ||
    code === 'EPIPE' ||
    code === '57P01' ||
    code === '08006' ||
    code === '08003' ||
    code === '08P01'
  ) {
    return true;
  }
  const msg = String(err.message || '');
  return /connection terminated unexpectedly|server closed the connection unexpectedly|could not send data/i.test(
    msg,
  );
}

function mapPasswordTxError(err) {
  if (!err || typeof err !== 'object') {
    return { status: 503, error: 'db_unavailable', message: 'Serviço temporariamente indisponível' };
  }
  if (err.code === 'AUDIT_TABLE_MISSING' || err.code === 'CREDENTIAL_SCHEMA_MISSING') {
    return { status: 503, error: 'db_unavailable', message: 'Serviço temporariamente indisponível' };
  }
  if (err.code === '55P03') {
    return { status: 503, error: 'lock_timeout', message: 'Serviço temporariamente indisponível' };
  }
  if (err.code === '40P01') {
    return { status: 503, error: 'deadlock', message: 'Serviço temporariamente indisponível' };
  }
  if (err.code === 'COMMIT_UNKNOWN') {
    return {
      status: 503,
      error: 'commit_unknown',
      message: 'Não foi possível confirmar a operação. Tente entrar com a nova senha ou solicite ajuda.',
    };
  }
  return { status: 503, error: 'db_unavailable', message: 'Serviço temporariamente indisponível' };
}

function isUserActiveForPasswordOps(user) {
  if (!user) return false;
  const hasStatus = Object.prototype.hasOwnProperty.call(user, 'status');
  const hasActive = Object.prototype.hasOwnProperty.call(user, 'is_active');
  if (hasStatus && hasActive) {
    return user.status === 'active' && user.is_active === true;
  }
  if (hasStatus) return user.status === 'active';
  if (hasActive) return user.is_active === true;
  return false;
}

async function assertCredentialEpochSchema(client) {
  const r = await client.query(
    `SELECT column_name
       FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'users'
        AND column_name IN ('auth_epoch', 'password_changed_at')`,
  );
  const cols = new Set(r.rows.map((row) => row.column_name));
  if (!cols.has('auth_epoch') || !cols.has('password_changed_at')) {
    const err = new Error('Credential epoch schema missing');
    err.code = 'CREDENTIAL_SCHEMA_MISSING';
    throw err;
  }
}

function passwordColumnFromRow(row) {
  if (row.password_hash !== undefined && row.password_hash !== null) return 'password_hash';
  if (row.password !== undefined) return 'password';
  return 'password_hash';
}

async function applyTxTimeouts(client) {
  await client.query(`SET LOCAL lock_timeout = '5s'`);
  await client.query(`SET LOCAL statement_timeout = '10s'`);
  await client.query(`SET LOCAL idle_in_transaction_session_timeout = '15s'`);
}

async function bumpCredentialEpoch(client, userId) {
  const upd = await client.query(
    `UPDATE users
        SET auth_epoch = auth_epoch + 1,
            password_changed_at = CURRENT_TIMESTAMP
      WHERE id = $1`,
    [userId],
  );
  if (upd.rowCount !== 1) {
    const err = new Error('Credential epoch update failed');
    err.code = 'EPOCH_UPDATE_FAILED';
    throw err;
  }
}

/**
 * PD-A3 — pending enrollment + MFA challenges (does not disable enabled TOTP).
 */
async function revokePendingMfaEnrollmentTx(client, userId) {
  const challenges = await client.query(
    `SELECT to_regclass('public.login_2fa_challenges') AS challenges`,
  );
  if (challenges.rows[0]?.challenges) {
    await client.query(
      `UPDATE login_2fa_challenges SET consumed_at = CURRENT_TIMESTAMP
       WHERE user_id = $1 AND consumed_at IS NULL`,
      [userId],
    );
  }

  const u2fa = await client.query(`SELECT to_regclass('public.user_2fa') AS u2fa`);
  if (u2fa.rows[0]?.u2fa) {
    await client.query(`DELETE FROM user_2fa WHERE user_id = $1 AND enabled_at IS NULL`, [userId]);
  }
}

async function revokeMfaAndRefreshTx(client, userId, refreshReason = 'Senha alterada') {
  await revokePendingMfaEnrollmentTx(client, userId);

  const refresh = await client.query(`SELECT to_regclass('public.refresh_tokens') AS rt`);
  if (refresh.rows[0]?.rt) {
    await client.query(
      `UPDATE refresh_tokens
          SET revoked_at = CURRENT_TIMESTAMP, revoked_reason = $2
        WHERE user_id = $1 AND revoked_at IS NULL`,
      [userId, refreshReason],
    );
  }
}

/**
 * CA-A03 — password change invalidates outstanding reset links without setting used_at
 * (used_at means consumed by the reset flow only).
 */
async function expireActiveResetTokensOnPasswordChangeTx(client, userId) {
  await client.query(
    `UPDATE password_reset_tokens
        SET expires_at = CURRENT_TIMESTAMP
      WHERE user_id = $1 AND used_at IS NULL`,
    [userId],
  );
}

/**
 * @param {number} userId
 * @param {(client: import('pg').PoolClient) => Promise<void>} runInTx
 */
async function withUserPasswordTransaction(userId, runInTx) {
  const pool = getPool();
  if (!pool) throw new Error('Database unavailable');
  const client = await pool.connect();
  let commitUnknown = false;
  try {
    await client.query('BEGIN');
    await applyTxTimeouts(client);
    await client.query(`SELECT pg_advisory_xact_lock($1, $2::integer)`, [
      ADVISORY_PASSWORD_NS,
      userId,
    ]);
    await assertCredentialEpochSchema(client);
    await runInTx(client);
    try {
      await client.query('COMMIT');
    } catch (commitError) {
      if (isCommitOutcomeUnknown(commitError)) {
        commitUnknown = true;
        const err = commitError instanceof Error ? commitError : new Error(String(commitError));
        err.code = 'COMMIT_UNKNOWN';
        throw err;
      }
      throw commitError;
    }
  } catch (error) {
    if (!commitUnknown) {
      try {
        await client.query('ROLLBACK');
      } catch {
        /* preserve primary */
      }
    } else {
      try {
        await client.query('ROLLBACK');
      } catch {
        /* outcome unknown — do not treat rollback as confirmed */
      }
      const mapped = mapPasswordTxError({ code: 'COMMIT_UNKNOWN' });
      throw Object.assign(new Error(mapped.message), { mapped, code: 'COMMIT_UNKNOWN' });
    }
    throw error;
  } finally {
    client.release();
  }
}

/**
 * @param {{ userId: number, email: string, verifiedHash: string, newHash: string, role?: string, expectedBoundEmail?: string }} params
 * @param {{ ipAddress?: string, surface?: string, role?: string }} auditMeta
 */
async function changePasswordInTransaction(params, auditMeta = {}) {
  const { userId, email, verifiedHash, newHash, expectedBoundEmail } = params;
  const normalizedEmail = email.trim().toLowerCase();

  try {
    await withUserPasswordTransaction(userId, async (client) => {
      const users = await client.query(`SELECT * FROM users WHERE id = $1 FOR NO KEY UPDATE`, [
        userId,
      ]);
      const row = users.rows[0];
      if (!row || !isUserActiveForPasswordOps(row)) {
        const err = new Error('Invalid credentials');
        err.code = 'AUTH_FAILED';
        throw err;
      }
      if (String(row.email || '').trim().toLowerCase() !== normalizedEmail) {
        const err = new Error('Invalid credentials');
        err.code = 'AUTH_FAILED';
        throw err;
      }
      if (expectedBoundEmail && expectedBoundEmail.toLowerCase() !== normalizedEmail) {
        const err = new Error('Invalid credentials');
        err.code = 'AUTH_FAILED';
        throw err;
      }
      const stored = row.password_hash ?? row.password ?? null;
      if (stored !== verifiedHash) {
        const err = new Error('Invalid credentials');
        err.code = 'AUTH_FAILED';
        throw err;
      }

      const col = passwordColumnFromRow(row);
      const pwUpd = await client.query(`UPDATE users SET ${col} = $1 WHERE id = $2`, [
        newHash,
        userId,
      ]);
      if (pwUpd.rowCount !== 1) {
        const err = new Error('Password update failed');
        err.code = 'AUTH_FAILED';
        throw err;
      }
      if (col === 'password_hash' && row.password != null) {
        await client.query(`UPDATE users SET password = NULL WHERE id = $1`, [userId]);
      }

      await bumpCredentialEpoch(client, userId);
      await expireActiveResetTokensOnPasswordChangeTx(client, userId);
      await revokeMfaAndRefreshTx(client, userId);
      await insertPasswordAuditTx(client, 'PasswordChanged', {
        userId,
        role: auditMeta.role ?? row.role,
        ip: auditMeta.ipAddress,
        surface: auditMeta.surface,
      });
    });
    return { ok: true };
  } catch (error) {
    if (error.code === 'AUTH_FAILED') {
      return {
        ok: false,
        status: 401,
        error: 'invalid_credentials',
        message: 'Credenciais inválidas',
      };
    }
    if (error.mapped) return { ok: false, ...error.mapped };
    return { ok: false, ...mapPasswordTxError(error) };
  }
}

/**
 * @param {{ tokenRowId: number, userId: number, passwordHash: string, expectedAuthEpoch: number }} params
 * @param {{ ipAddress?: string, surface?: string }} auditMeta
 */
async function resetPasswordInTransaction(params, auditMeta = {}) {
  const { tokenRowId, userId, passwordHash, expectedAuthEpoch } = params;

  try {
    await withUserPasswordTransaction(userId, async (client) => {
      const users = await client.query(`SELECT * FROM users WHERE id = $1 FOR NO KEY UPDATE`, [
        userId,
      ]);
      const row = users.rows[0];
      if (!row || !isUserActiveForPasswordOps(row)) {
        const err = new Error('Invalid token');
        err.code = 'AUTH_FAILED';
        throw err;
      }
      if (Number(row.auth_epoch) !== Number(expectedAuthEpoch)) {
        const err = new Error('Invalid token');
        err.code = 'AUTH_FAILED';
        throw err;
      }

      const tok = await client.query(
        `SELECT id FROM password_reset_tokens
          WHERE id = $1 AND user_id = $2 AND used_at IS NULL AND expires_at > now()
          FOR UPDATE`,
        [tokenRowId, userId],
      );
      if (!tok.rows.length) {
        const err = new Error('Invalid token');
        err.code = 'AUTH_FAILED';
        throw err;
      }

      const col = passwordColumnFromRow(row);
      const pwUpd = await client.query(`UPDATE users SET ${col} = $1 WHERE id = $2`, [
        passwordHash,
        userId,
      ]);
      if (pwUpd.rowCount !== 1) {
        const err = new Error('Password update failed');
        err.code = 'AUTH_FAILED';
        throw err;
      }
      if (col === 'password_hash' && row.password != null) {
        await client.query(`UPDATE users SET password = NULL WHERE id = $1`, [userId]);
      }

      await bumpCredentialEpoch(client, userId);

      const consumed = await client.query(
        `UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP
         WHERE id = $1 AND used_at IS NULL
         RETURNING id`,
        [tokenRowId],
      );
      if (consumed.rowCount !== 1) {
        const err = new Error('Token consume failed');
        err.code = 'TOKEN_CONSUME_FAILED';
        throw err;
      }

      await client.query(
        `UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP
         WHERE user_id = $1 AND used_at IS NULL AND id <> $2`,
        [userId, tokenRowId],
      );

      await revokeMfaAndRefreshTx(client, userId, 'Senha redefinida');
      await insertPasswordAuditTx(client, 'PasswordResetSucceeded', {
        userId,
        role: row.role,
        ip: auditMeta.ipAddress,
        surface: auditMeta.surface,
      });
    });
    return { ok: true };
  } catch (error) {
    if (error.code === 'AUTH_FAILED') {
      return {
        ok: false,
        status: 401,
        error: 'invalid_token',
        message: 'Token inválido ou expirado',
      };
    }
    if (error.mapped) return { ok: false, ...error.mapped };
    return { ok: false, ...mapPasswordTxError(error) };
  }
}

module.exports = {
  changePasswordInTransaction,
  resetPasswordInTransaction,
  mapPasswordTxError,
  isUserActiveForPasswordOps,
  withUserPasswordTransaction,
  revokePendingMfaEnrollmentTx,
};