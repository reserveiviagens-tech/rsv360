const crypto = require('crypto');

function base64UrlDecode(input) {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

function base64UrlEncode(buffer) {
  return buffer
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/**
 * Verifica JWT HS256 (compatível com site-publico jsonwebtoken).
 * PR-04a: rejeita header.alg ≠ HS256 ANTES do HMAC (alg:none / confusion).
 */
function verifyJwt(token, secret, options = {}) {
  if (!token || typeof token !== 'string') return null;
  if (!secret || typeof secret !== 'string') return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [encodedHeader, encodedPayload, signature] = parts;

  let header;
  try {
    header = JSON.parse(base64UrlDecode(encodedHeader).toString('utf8'));
  } catch {
    return null;
  }
  if (!header || header.alg !== 'HS256') {
    return null;
  }

  const expected = base64UrlEncode(
    crypto.createHmac('sha256', secret).update(`${encodedHeader}.${encodedPayload}`).digest()
  );

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(base64UrlDecode(encodedPayload).toString('utf8'));
    if (options.requireType && payload.type !== options.requireType) {
      return null;
    }
    if (payload.exp && Date.now() / 1000 >= payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function verifyAccessToken(token, secret) {
  const payload = verifyJwt(token, secret);
  if (!payload) return null;
  if (payload.purpose === 'mfa_enrollment') return null;
  if (payload.type === 'refresh') return null;
  return payload;
}

function verifyMfaEnrollmentToken(token, secret) {
  const payload = verifyJwt(token, secret);
  if (!payload || payload.purpose !== 'mfa_enrollment') return null;
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) return null;
  return payload;
}

function verifyRefreshToken(token, secret) {
  return verifyJwt(token, secret, { requireType: 'refresh' });
}

function signJwt(payload, secret, expiresInSeconds) {
  const header = base64UrlEncode(Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const now = Math.floor(Date.now() / 1000);
  const bodyPayload = { ...payload, iat: payload.iat ?? now, exp: now + expiresInSeconds };
  const encodedPayload = base64UrlEncode(Buffer.from(JSON.stringify(bodyPayload)));
  const signature = base64UrlEncode(
    crypto.createHmac('sha256', secret).update(`${header}.${encodedPayload}`).digest()
  );
  return `${header}.${encodedPayload}.${signature}`;
}

function extractBearerToken(req) {
  const authHeader = req.header('authorization') || req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  return token || null;
}

module.exports = {
  verifyAccessToken,
  verifyMfaEnrollmentToken,
  verifyRefreshToken,
  verifyJwt,
  signJwt,
  extractBearerToken,
};
