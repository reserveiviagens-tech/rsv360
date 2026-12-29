const { queryDatabase, isDbRefreshEnabled, withDatabaseTransaction } = require('./refresh-token.service');
const {
  enforceMemoryRateLimit,
  resetMemoryRateLimit,
} = require('./memory-rate-limit');

const isDev = process.env.NODE_ENV !== 'production';

const RATE_LIMIT_CONFIGS = {
  login: isDev
    ? { maxAttempts: 50, windowMs: 15 * 60 * 1000, blockDurationMs: 60 * 1000 }
    : { maxAttempts: 5, windowMs: 15 * 60 * 1000, blockDurationMs: 30 * 60 * 1000 },
  refresh: { maxAttempts: 10, windowMs: 60 * 1000, blockDurationMs: 5 * 60 * 1000 },
  'forgot-password': isDev
    ? { maxAttempts: 50, windowMs: 60 * 60 * 1000, blockDurationMs: 60 * 1000 }
    : { maxAttempts: 5, windowMs: 60 * 60 * 1000, blockDurationMs: 60 * 60 * 1000 },
  'reset-password': isDev
    ? { maxAttempts: 50, windowMs: 60 * 60 * 1000, blockDurationMs: 60 * 1000 }
    : { maxAttempts: 10, windowMs: 60 * 60 * 1000, blockDurationMs: 30 * 60 * 1000 },
  '2fa-verify': isDev
    ? { maxAttempts: 50, windowMs: 15 * 60 * 1000, blockDurationMs: 60 * 1000 }
    : { maxAttempts: 5, windowMs: 15 * 60 * 1000, blockDurationMs: 15 * 60 * 1000 },
  '2fa-setup': isDev
    ? { maxAttempts: 50, windowMs: 15 * 60 * 1000, blockDurationMs: 60 * 1000 }
    : { maxAttempts: 5, windowMs: 15 * 60 * 1000, blockDurationMs: 15 * 60 * 1000 },
  '2fa-verify-setup': isDev
    ? { maxAttempts: 50, windowMs: 15 * 60 * 1000, blockDurationMs: 60 * 1000 }
    : { maxAttempts: 5, windowMs: 15 * 60 * 1000, blockDurationMs: 15 * 60 * 1000 },
  session: isDev
    ? { maxAttempts: 300, windowMs: 60 * 1000, blockDurationMs: 60 * 1000 }
    : { maxAttempts: 120, windowMs: 60 * 1000, blockDurationMs: 60 * 1000 },
  'change-password': isDev
    ? { maxAttempts: 50, windowMs: 15 * 60 * 1000, blockDurationMs: 60 * 1000 }
    : { maxAttempts: 5, windowMs: 15 * 60 * 1000, blockDurationMs: 15 * 60 * 1000 },
  // HIG-02 — SSO code exchange (token endpoint sibling of refresh)
  'sso-exchange': { maxAttempts: 10, windowMs: 60 * 1000, blockDurationMs: 5 * 60 * 1000 },
};

function isRateLimitEnabled() {
  return isDbRefreshEnabled();
}

function storeUnavailableResult() {
  return {
    allowed: false,
    remainingAttempts: 0,
    storeUnavailable: true,
  };
}

/** Wall-clock UTC stored in TIMESTAMP columns (see database/g4-auth-smoke-tables.sql). */
const SQL_UTC_TIMESTAMP = '(clock_timestamp() AT TIME ZONE \'UTC\')';

async function readDbNowMs(query) {
  const rows = await query('SELECT EXTRACT(EPOCH FROM clock_timestamp()) * 1000 AS ms');
  return Number(rows[0].ms);
}

async function applyRateLimitRowUpdate(query, rateLimit, config, nowMs) {
  const lastAttemptMs = Number(rateLimit.last_attempt_ms);
  const windowStartMs = nowMs - config.windowMs;
  const blockSeconds = config.blockDurationMs / 1000;

  if (rateLimit.blocked_until_ms != null) {
    const blockedUntilMs = Number(rateLimit.blocked_until_ms);
    if (blockedUntilMs > nowMs) {
      return {
        allowed: false,
        remainingAttempts: 0,
        blockedUntil: new Date(blockedUntilMs),
      };
    }
    await query(
      `UPDATE auth_rate_limits
       SET attempt_count = 1, last_attempt_at = ${SQL_UTC_TIMESTAMP}, blocked_until = NULL
       WHERE id = $1`,
      [rateLimit.id]
    );
    return { allowed: true, remainingAttempts: config.maxAttempts - 1 };
  }

  if (lastAttemptMs < windowStartMs) {
    await query(
      `UPDATE auth_rate_limits
       SET attempt_count = 1, last_attempt_at = ${SQL_UTC_TIMESTAMP}
       WHERE id = $1`,
      [rateLimit.id]
    );
    return { allowed: true, remainingAttempts: config.maxAttempts - 1 };
  }

  if (rateLimit.attempt_count >= config.maxAttempts) {
    const blockedRows = await query(
      `UPDATE auth_rate_limits
       SET blocked_until = ${SQL_UTC_TIMESTAMP} + make_interval(secs => $2)
       WHERE id = $1
       RETURNING EXTRACT(EPOCH FROM (blocked_until AT TIME ZONE 'UTC')) * 1000 AS blocked_until_ms`,
      [rateLimit.id, blockSeconds]
    );
    const blockedUntilMs = blockedRows[0]?.blocked_until_ms
      ? Number(blockedRows[0].blocked_until_ms)
      : nowMs + config.blockDurationMs;
    return {
      allowed: false,
      remainingAttempts: 0,
      blockedUntil: new Date(blockedUntilMs),
    };
  }

  await query(
    `UPDATE auth_rate_limits
     SET attempt_count = attempt_count + 1, last_attempt_at = ${SQL_UTC_TIMESTAMP}
     WHERE id = $1`,
    [rateLimit.id]
  );

  return {
    allowed: true,
    remainingAttempts: config.maxAttempts - rateLimit.attempt_count - 1,
  };
}

/**
 * PG5 Frente 2 — transactional check with row lock (SELECT FOR UPDATE).
 * Preserves PR-06a fail-closed semantics outside the transaction path.
 */
async function checkRateLimit(identifier, identifierType, action) {
  if (!isRateLimitEnabled()) {
    return storeUnavailableResult();
  }

  const config = RATE_LIMIT_CONFIGS[action] || {
    maxAttempts: 10,
    windowMs: 60 * 1000,
    blockDurationMs: 5 * 60 * 1000,
  };

  try {
    const outcome = await withDatabaseTransaction(async (query) => {
      const inserted = await query(
        `INSERT INTO auth_rate_limits (identifier, identifier_type, action, attempt_count, last_attempt_at)
         VALUES ($1, $2, $3, 1, ${SQL_UTC_TIMESTAMP})
         ON CONFLICT (identifier, identifier_type, action) DO NOTHING
         RETURNING *`,
        [identifier, identifierType, action]
      );

      if (inserted.length > 0) {
        return { allowed: true, remainingAttempts: config.maxAttempts - 1 };
      }

      const locked = await query(
        `SELECT *,
            EXTRACT(EPOCH FROM (last_attempt_at AT TIME ZONE 'UTC')) * 1000 AS last_attempt_ms,
            CASE WHEN blocked_until IS NULL THEN NULL
                 ELSE EXTRACT(EPOCH FROM (blocked_until AT TIME ZONE 'UTC')) * 1000 END AS blocked_until_ms
         FROM auth_rate_limits
         WHERE identifier = $1 AND identifier_type = $2 AND action = $3
         FOR UPDATE`,
        [identifier, identifierType, action]
      );

      if (locked.length === 0) {
        throw new Error('rate limit row missing after upsert');
      }

      const nowMs = await readDbNowMs(query);
      return applyRateLimitRowUpdate(query, locked[0], config, nowMs);
    });

    if (outcome == null) {
      return storeUnavailableResult();
    }
    return outcome;
  } catch (error) {
    console.error('[AUTH] rate-limit transaction error:', error.message);
    return storeUnavailableResult();
  }
}

async function resetRateLimit(identifier, identifierType, action) {
  if (!isRateLimitEnabled()) return;
  try {
    await queryDatabase(
      `DELETE FROM auth_rate_limits
       WHERE identifier = $1 AND identifier_type = $2 AND action = $3`,
      [identifier, identifierType, action]
    );
  } catch (error) {
    console.error('[AUTH] rate-limit reset error:', error.message);
  }
}

async function recordLoginAttempt(email, ipAddress, userAgent, success, failureReason) {
  if (!isRateLimitEnabled()) return;
  try {
    await queryDatabase(
      `INSERT INTO login_attempts (email, ip_address, user_agent, success, failure_reason)
       VALUES ($1, $2, $3, $4, $5)`,
      [email, ipAddress, userAgent || null, success, failureReason || null]
    );
  } catch (error) {
    console.error('[AUTH] login_attempts insert error:', error.message);
  }
}

/**
 * Login rate limit — DB store when available; memory fallback for pilot / no-DB (PR-06a).
 * Never unlimited.
 */
async function enforceLoginRateLimit(email, ipAddress) {
  const normalizedEmail = String(email || '').toLowerCase();
  const ip = ipAddress || 'unknown';
  const allowMemoryFallback =
    process.env.NODE_ENV !== 'production' ||
    process.env.REDIS_DISABLED === 'true' ||
    process.env.AUTH_RATE_LIMIT_MEMORY === 'true';

  if (isRateLimitEnabled()) {
    const ipCheck = await checkRateLimit(ip, 'ip', 'login');
    if (!ipCheck.storeUnavailable) {
      if (!ipCheck.allowed) return ipCheck;
      const emailCheck = await checkRateLimit(normalizedEmail, 'email', 'login');
      if (!emailCheck.storeUnavailable) return emailCheck;
      if (!allowMemoryFallback) return emailCheck;
      console.warn('[AUTH] rate-limit DB indisponível — fallback memória (login/email)');
    } else if (!allowMemoryFallback) {
      return ipCheck;
    } else {
      console.warn('[AUTH] rate-limit DB indisponível — fallback memória (login/ip)');
    }
  }

  const config = RATE_LIMIT_CONFIGS.login;
  const memIp = enforceMemoryRateLimit(`login:ip:${ip}`, config);
  if (!memIp.allowed) return memIp;
  return enforceMemoryRateLimit(`login:email:${normalizedEmail}`, config);
}

async function resetLoginRateLimit(email, ipAddress) {
  const normalizedEmail = String(email || '').toLowerCase();
  const ip = ipAddress || 'unknown';
  if (isRateLimitEnabled()) {
    await resetRateLimit(ip, 'ip', 'login');
    await resetRateLimit(normalizedEmail, 'email', 'login');
    return;
  }
  resetMemoryRateLimit(`login:ip:${ip}`);
  resetMemoryRateLimit(`login:email:${normalizedEmail}`);
}

async function enforceForgotPasswordRateLimit(email, ipAddress) {
  const ipCheck = await checkRateLimit(ipAddress || 'unknown', 'ip', 'forgot-password');
  if (!ipCheck.allowed) return ipCheck;
  return checkRateLimit(email.toLowerCase(), 'email', 'forgot-password');
}

async function enforceResetPasswordRateLimit(ipAddress) {
  return checkRateLimit(ipAddress || 'unknown', 'ip', 'reset-password');
}

async function enforceTwoFactorVerifyRateLimit(identifier) {
  return checkRateLimit(identifier || 'unknown', 'temp_token', '2fa-verify');
}

function allowMemoryRateLimitFallback() {
  return (
    process.env.NODE_ENV !== 'production' ||
    process.env.REDIS_DISABLED === 'true' ||
    process.env.AUTH_RATE_LIMIT_MEMORY === 'true'
  );
}

/**
 * DB-backed rate limit with optional memory fallback (PR-06a / PG5 PR-2 CodeQL).
 * Fail-closed when store is required but unavailable (production without fallback flags).
 */
async function enforceRateLimitWithMemoryFallback(identifier, identifierType, action, memoryKey) {
  const allowMemoryFallback = allowMemoryRateLimitFallback();

  if (isRateLimitEnabled()) {
    const check = await checkRateLimit(identifier, identifierType, action);
    if (!check.storeUnavailable) {
      return check;
    }
    if (!allowMemoryFallback) {
      return check;
    }
    console.warn(`[AUTH] rate-limit DB indisponível — fallback memória (${action})`);
  } else if (!allowMemoryFallback) {
    return storeUnavailableResult();
  }

  const config = RATE_LIMIT_CONFIGS[action] || RATE_LIMIT_CONFIGS.login;
  return enforceMemoryRateLimit(memoryKey, config);
}

async function enforceSessionRateLimit(ipAddress) {
  const ip = ipAddress || 'unknown';
  return enforceRateLimitWithMemoryFallback(ip, 'ip', 'session', `session:ip:${ip}`);
}

async function enforceTwoFactorSetupRateLimit(userId) {
  const id = String(userId);
  return enforceRateLimitWithMemoryFallback(id, 'user_id', '2fa-setup', `2fa-setup:user:${id}`);
}

async function enforceTwoFactorVerifySetupRateLimit(userId) {
  const id = String(userId);
  return enforceRateLimitWithMemoryFallback(
    id,
    'user_id',
    '2fa-verify-setup',
    `2fa-verify-setup:user:${id}`
  );
}

async function enforceChangePasswordRateLimit(email, ipAddress) {
  const ipCheck = await checkRateLimit(ipAddress || 'unknown', 'ip', 'change-password');
  if (!ipCheck.allowed) return ipCheck;
  return checkRateLimit(String(email || '').toLowerCase() || 'unknown', 'email', 'change-password');
}

/** HIG-02 — IP rate limit for POST /sso/exchange (DB store or memory when no DB). */
async function enforceSsoExchangeRateLimit(ipAddress) {
  const ip = ipAddress || 'unknown';
  if (isRateLimitEnabled()) {
    return checkRateLimit(ip, 'ip', 'sso-exchange');
  }
  return enforceMemoryRateLimit(`sso-exchange:ip:${ip}`, RATE_LIMIT_CONFIGS['sso-exchange']);
}

/**
 * Client IP for rate limits and audit (PR-06 / MF-D).
 * Uses Express `req.ip` so TRUST_PROXY allowlist in app.js governs forwarded headers.
 * Does not read X-Forwarded-For directly (prevents client-forged audit IP when trust proxy is off).
 */
function normalizeIp(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return trimmed.replace(/^::ffff:/, '');
}

/** Audit-safe client IP: reject non-numeric host shapes (MF-D). */
function isPlausibleClientIp(value) {
  if (!value || typeof value !== 'string') return false;
  if (value === '::1' || value === 'localhost') return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(value)) return true;
  if (value.includes(':')) return true;
  return false;
}

function getClientIp(req) {
  if (!req) return 'unknown';
  const fromExpress = normalizeIp(req.ip);
  if (fromExpress && isPlausibleClientIp(fromExpress)) return fromExpress;
  const remote = normalizeIp(req.socket?.remoteAddress);
  if (remote && isPlausibleClientIp(remote)) return remote;
  return 'unknown';
}

function rateLimitDeniedStatus(check) {
  return check.storeUnavailable ? 503 : 429;
}

function rateLimitDeniedBody(check) {
  if (check.storeUnavailable) {
    return {
      success: false,
      error: 'Serviço temporariamente indisponível',
    };
  }
  return {
    success: false,
    error: 'Muitas tentativas. Tente novamente mais tarde.',
    blocked_until: check.blockedUntil?.toISOString?.() || check.blockedUntil,
  };
}

module.exports = {
  isRateLimitEnabled,
  checkRateLimit,
  enforceLoginRateLimit,
  enforceForgotPasswordRateLimit,
  enforceResetPasswordRateLimit,
  enforceTwoFactorVerifyRateLimit,
  enforceSessionRateLimit,
  enforceTwoFactorSetupRateLimit,
  enforceTwoFactorVerifySetupRateLimit,
  enforceChangePasswordRateLimit,
  enforceSsoExchangeRateLimit,
  resetLoginRateLimit,
  recordLoginAttempt,
  getClientIp,
  rateLimitDeniedStatus,
  rateLimitDeniedBody,
  RATE_LIMIT_CONFIGS,
};
