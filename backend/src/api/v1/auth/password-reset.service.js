const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { queryDatabase, isDbRefreshEnabled } = require('./refresh-token.service');
const { resetPasswordInTransaction } = require('./password-transaction.service');
const { sendPasswordResetEmail } = require('./password-reset-email.service');

const GENERIC_FORGOT_MESSAGE = 'Se o e-mail existir, enviaremos instruções.';
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;
const DEV_RESET_BASE_FALLBACK = 'http://localhost:3000';

class PasswordResetBaseMissingError extends Error {
  constructor() {
    super(
      'PASSWORD_RESET_BASE_URL or NEXT_PUBLIC_PRIMARY_SITE_URL is required in production (fail-closed).'
    );
    this.name = 'PasswordResetBaseMissingError';
    this.code = 'PASSWORD_RESET_BASE_MISSING';
  }
}

function readNonEmpty(env, key) {
  const raw = env[key];
  if (raw == null) return undefined;
  const trimmed = String(raw).trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * PR-16a — canonical reset base (never Host / X-Forwarded-Host).
 * Chain: PASSWORD_RESET_BASE_URL → PRIMARY_SITE_URL (NEXT_PUBLIC_PRIMARY_SITE_URL | PRIMARY_SITE_URL).
 * Legacy PASSWORD_RESET_URL_BASE = alias of the specific slot. FRONTEND_URL removed from chain.
 */
function resolvePasswordResetBaseUrl(env = process.env) {
  const specific =
    readNonEmpty(env, 'PASSWORD_RESET_BASE_URL') ||
    readNonEmpty(env, 'PASSWORD_RESET_URL_BASE');
  if (specific) {
    return specific.replace(/\/$/, '');
  }

  const primary =
    readNonEmpty(env, 'NEXT_PUBLIC_PRIMARY_SITE_URL') ||
    readNonEmpty(env, 'PRIMARY_SITE_URL');
  if (primary) {
    return primary.replace(/\/$/, '');
  }

  if (env.NODE_ENV === 'production') {
    throw new PasswordResetBaseMissingError();
  }

  return DEV_RESET_BASE_FALLBACK;
}

function buildResetUrl(token, env = process.env) {
  const base = resolvePasswordResetBaseUrl(env);

  if (base.includes('/redefinir-senha')) {
    const separator = base.includes('?') ? '&' : '?';
    return `${base}${separator}token=${encodeURIComponent(token)}`;
  }

  return `${base}/redefinir-senha?token=${encodeURIComponent(token)}`;
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function generateResetToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function hashPassword(password) {
  return bcrypt.hash(password, 12);
}

async function updateUserPassword(userId, passwordHash) {
  try {
    await queryDatabase('UPDATE users SET password_hash = $1 WHERE id = $2', [
      passwordHash,
      userId,
    ]);
  } catch (error) {
    if (String(error.message).includes('password_hash')) {
      await queryDatabase('UPDATE users SET password = $1 WHERE id = $2', [
        passwordHash,
        userId,
      ]);
      return;
    }
    throw error;
  }
}

async function invalidateActiveResetTokens(userId) {
  await queryDatabase(
    `UPDATE password_reset_tokens
     SET used_at = CURRENT_TIMESTAMP
     WHERE user_id = $1 AND used_at IS NULL`,
    [userId]
  );
}

async function createResetToken(userId) {
  const rawToken = generateResetToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

  await queryDatabase(
    `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, $3)`,
    [userId, tokenHash, expiresAt.toISOString()]
  );

  return rawToken;
}

async function findValidResetToken(rawToken) {
  const tokenHash = hashToken(rawToken);
  const rows = await queryDatabase(
    `SELECT id, user_id, expires_at, used_at
     FROM password_reset_tokens
     WHERE token_hash = $1
     LIMIT 1`,
    [tokenHash]
  );
  const row = rows?.[0];
  if (!row || row.used_at) {
    return null;
  }
  if (new Date(row.expires_at) <= new Date()) {
    return null;
  }
  return row;
}

function passwordResetConfigUnavailable() {
  console.error(
    '[AUTH] password reset base missing in production (fail-closed); email not sent'
  );
  return {
    error: 'config',
    status: 503,
    message: 'Serviço de redefinição temporariamente indisponível',
  };
}

async function requestPasswordReset(email) {
  if (!isDbRefreshEnabled()) {
    return null;
  }

  const normalized = normalizeEmail(email);
  if (!normalized) {
    return { error: 'validation', status: 400, message: 'E-mail é obrigatório' };
  }
  if (!isValidEmail(normalized)) {
    return { error: 'validation', status: 400, message: 'E-mail inválido' };
  }

  // PR-16a — resolve base before user lookup (uniform 503; no email enumeration).
  try {
    resolvePasswordResetBaseUrl();
  } catch (error) {
    if (error instanceof PasswordResetBaseMissingError) {
      return passwordResetConfigUnavailable();
    }
    throw error;
  }

  const users = await queryDatabase('SELECT id, email, name FROM users WHERE email = $1', [
    normalized,
  ]);

  if (users?.length) {
    const user = users[0];
    await invalidateActiveResetTokens(user.id);
    const token = await createResetToken(user.id);
    await sendPasswordResetEmail({
      email: user.email,
      name: user.name,
      resetUrl: buildResetUrl(token),
      token,
    });
  }

  return { message: GENERIC_FORGOT_MESSAGE };
}

function normalizeResetPayload(body = {}) {
  const token = typeof body.token === 'string' ? body.token.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const passwordConfirmation =
    typeof body.password_confirmation === 'string'
      ? body.password_confirmation
      : typeof body.passwordConfirmation === 'string'
        ? body.passwordConfirmation
        : password;

  return { token, password, passwordConfirmation };
}

async function resetPasswordWithToken(payload, meta = {}) {
  if (!isDbRefreshEnabled()) {
    return null;
  }

  const { token, password, passwordConfirmation } = normalizeResetPayload(payload);

  if (!token || !password) {
    return {
      error: 'validation',
      status: 400,
      message: 'Token e senha são obrigatórios',
    };
  }

  if (password.length < 8) {
    return {
      error: 'validation',
      status: 400,
      message: 'Senha deve ter pelo menos 8 caracteres',
    };
  }

  if (password !== passwordConfirmation) {
    return {
      error: 'validation',
      status: 400,
      message: 'Confirmação de senha não confere',
    };
  }

  const resetRow = await findValidResetToken(token);
  if (!resetRow) {
    return { error: 'invalid_token', status: 401, message: 'Token inválido ou expirado' };
  }

  const epochRows = await queryDatabase(
    `SELECT auth_epoch FROM users WHERE id = $1 LIMIT 1`,
    [resetRow.user_id],
  );
  const expectedAuthEpoch = Number(epochRows?.[0]?.auth_epoch ?? 0);

  const passwordHash = await hashPassword(password);
  const txResult = await resetPasswordInTransaction(
    {
      tokenRowId: resetRow.id,
      userId: resetRow.user_id,
      passwordHash,
      expectedAuthEpoch,
    },
    { ipAddress: meta.ipAddress, surface: meta.surface },
  );

  if (!txResult.ok) {
    return {
      error: txResult.error || 'db_unavailable',
      status: txResult.status || 503,
      message: txResult.message || 'Serviço temporariamente indisponível',
    };
  }

  return { message: 'Senha alterada. Faça login.' };
}

module.exports = {
  requestPasswordReset,
  resetPasswordWithToken,
  isDbPasswordResetEnabled: isDbRefreshEnabled,
  hashToken,
  buildResetUrl,
  resolvePasswordResetBaseUrl,
  PasswordResetBaseMissingError,
  GENERIC_FORGOT_MESSAGE,
};
