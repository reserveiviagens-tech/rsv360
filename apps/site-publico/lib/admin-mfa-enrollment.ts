import { createHmac } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { assertCookieMutationOrigin } from '../../../packages/shared/dist/http/cors-origins.js';
import { findCurrentDatabaseAdmin } from '@/lib/admin-session';
import { normalizeDatabaseUserId } from '@/lib/admin-token';

const COOKIE = 'admin_mfa_enrollment';
const MAX_AGE = 3600;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 20;
const MAX_BUCKETS = 1000;

type Data = Record<string, unknown>;
type Enrollment = { userId: string; role: 'admin' | 'manager'; expiresAt: number };
type Bucket = { count: number; resetAt: number };

const stateKey = Symbol.for('rsv360.admin-mfa-enrollment');
const globalState = globalThis as typeof globalThis & {
  [stateKey]?: { buckets: Map<string, Bucket>; active: Set<string> };
};
function state() {
  if (!globalState[stateKey]) {
    globalState[stateKey] = { buckets: new Map(), active: new Set() };
  }
  return globalState[stateKey]!;
}

export function clearMfaEnrollmentLimitsForTests() {
  if (process.env.NODE_ENV === 'test') {
    state().buckets.clear();
    state().active.clear();
  }
}

function isRecord(value: unknown): value is Data {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Restrict this proxy to enrollment tokens. The backend verifies the signature
 * on every request; decoded claims alone never authorize an operation.
 */
function readEnrollment(token: unknown): Enrollment | null {
  if (typeof token !== 'string' || token.length > 3800) return null;
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return null;
  try {
    const claims: unknown = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    if (!isRecord(claims) || claims.purpose !== 'mfa_enrollment') return null;
    const userId = normalizeDatabaseUserId(claims.userId);
    if (!userId || (claims.role !== 'admin' && claims.role !== 'manager')) return null;
    if (typeof claims.exp !== 'number' || !Number.isFinite(claims.exp)) return null;
    if (claims.exp <= Math.floor(Date.now() / 1000)) return null;
    return { userId, role: claims.role, expiresAt: claims.exp };
  } catch {
    return null;
  }
}

function json(body: Data, status = 200, clear = false): NextResponse {
  const response = NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  });
  if (clear) clearAdminMfaEnrollmentCookie(response);
  return response;
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    path: '/api/admin/auth/mfa-enroll',
    maxAge,
  };
}

export function clearAdminMfaEnrollmentCookie(response: NextResponse) {
  response.cookies.set(COOKIE, '', cookieOptions(0));
}

/** Move the enrollment token from the login response body into an HttpOnly cookie. */
export function adminMfaEnrollmentLoginResponse(challenge: Data): NextResponse {
  const token = challenge.enrollment_token;
  const enrollment = readEnrollment(token);
  if (!enrollment || typeof token !== 'string') {
    return json({ success: false, error: 'Resposta de autenticação incompleta.' }, 502);
  }
  const remaining = enrollment.expiresAt - Math.floor(Date.now() / 1000);
  const requested = typeof challenge.expires_in === 'number' ? Math.floor(challenge.expires_in) : MAX_AGE;
  const maxAge = Math.min(MAX_AGE, remaining, requested);
  if (maxAge <= 0) {
    return json({ success: false, error: 'Resposta de autenticação incompleta.' }, 502);
  }
  const response = json({
    success: true,
    data: {
      requires_mfa_enrollment: true,
      ...(typeof challenge.expires_in === 'number' ? { expires_in: challenge.expires_in } : {}),
    },
  });
  response.cookies.set(COOKIE, token, cookieOptions(maxAge));
  return response;
}

/** Opaque rate-limit key — HMAC(server secret, token), not a password hash. */
function enrollmentRateLimitKey(token: string): string {
  const secret = process.env.ADMIN_JWT_SECRET || process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('ADMIN_JWT_SECRET nao configurado');
    }
    return createHmac('sha256', 'test-mfa-enrollment-rate-limit').update(token).digest('hex');
  }
  return createHmac('sha256', secret).update(token).digest('hex');
}

function backendAuthBase(): string {
  return (
    process.env.AUTH_V1_BASE_URL ||
    process.env.BACKEND_URL ||
    process.env.BACKEND_INTERNAL_URL ||
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://127.0.0.1:3002'
  ).replace(/\/$/, '');
}

/**
 * The site cannot verify the backend signature. Limit each exact token so that
 * a forged token cannot exhaust another user's allowance. The backend enforces
 * the per-user limit after verifying the signature.
 */
function consume(token: string): boolean {
  const { buckets } = state();
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (now >= bucket.resetAt) buckets.delete(key);
  }
  const key = enrollmentRateLimitKey(token);
  let bucket = buckets.get(key);
  if (!bucket) {
    if (buckets.size >= MAX_BUCKETS) {
      // Evict the oldest entry; the backend still limits verified users.
      const oldest = buckets.keys().next().value;
      if (oldest !== undefined) buckets.delete(oldest);
    }
    bucket = { count: 0, resetAt: now + WINDOW_MS };
    buckets.set(key, bucket);
  }
  if (bucket.count >= MAX_REQUESTS) return false;
  bucket.count += 1;
  return true;
}

async function readJson(request: NextRequest): Promise<Data | null> {
  const type = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') return null;
  try {
    const text = await request.text();
    if (text.length > 2048) return null;
    const body: unknown = JSON.parse(text);
    return isRecord(body) ? body : null;
  } catch {
    return null;
  }
}

export async function handleAdminMfaEnrollment(
  request: NextRequest,
  action: 'setup' | 'verify',
): Promise<NextResponse> {
  const origin = assertCookieMutationOrigin({
    origin: request.headers.get('origin'),
    referer: request.headers.get('referer'),
  });
  if (!origin.ok) {
    return json({ success: false, error: 'Origem da requisição não permitida.' }, 403);
  }

  const token = request.cookies.get(COOKIE)?.value;
  const enrollment = readEnrollment(token);
  if (!token || !enrollment) {
    return json(
      { success: false, error: 'Cadastro MFA indisponível ou expirado. Faça login novamente.' },
      401,
      token !== undefined,
    );
  }

  if (!consume(token)) {
    return json({ success: false, error: 'Muitas tentativas. Tente novamente mais tarde.' }, 429);
  }

  const body = await readJson(request);
  if (!body) return json({ success: false, error: 'Requisição inválida.' }, 400);

  let code = '';
  if (action === 'verify') {
    if (typeof body.code !== 'string' || !/^\d{6}$/.test(body.code)) {
      return json({ success: false, error: 'Informe o código de 6 dígitos.' }, 400);
    }
    code = body.code;
  }

  const { active } = state();
  const activeKey = enrollmentRateLimitKey(token);
  if (active.has(activeKey)) {
    return json({ success: false, error: 'Já existe uma operação de cadastro em andamento.' }, 409);
  }
  active.add(activeKey);

  try {
    const current = await findCurrentDatabaseAdmin(enrollment.userId, enrollment.role);
    if (!current) return json({ success: false, error: 'Acesso negado.' }, 403, true);

    const forwarded = request.headers.get('x-forwarded-for');
    const ip = forwarded ? forwarded.split(',')[0]?.trim() || 'unknown' : 'unknown';
    const endpoint = action === 'setup' ? 'setup' : 'verify-setup';
    const upstream = await fetch(`${backendAuthBase()}/api/v1/auth/2fa/${endpoint}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'X-RSV-Enrollment-Only': 'true',
        'x-forwarded-for': ip,
        'user-agent': request.headers.get('user-agent') || 'site-publico-admin',
      },
      ...(action === 'verify' ? { body: JSON.stringify({ code }) } : {}),
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });

    if (!upstream.ok) {
      if (upstream.status === 429) {
        return json({ success: false, error: 'Muitas tentativas. Tente novamente mais tarde.' }, 429);
      }
      const failure: unknown = await upstream.json().catch(() => null);
      const terminal = isRecord(failure) && failure.enrollment_terminal === true;
      if (upstream.status === 401 && action === 'verify' && !terminal) {
        return json({ success: false, error: 'Código inválido.' }, 401);
      }
      if (upstream.status === 401 || upstream.status === 403) {
        return json(
          { success: false, error: 'Cadastro MFA indisponível ou expirado. Faça login novamente.' },
          upstream.status,
          true,
        );
      }
      if (upstream.status === 400) {
        return json(
          { success: false, error: 'Não foi possível continuar o cadastro MFA. Faça login novamente.' },
          400,
          true,
        );
      }
      // An unexpected confirmation failure may have occurred after the backend completed enrollment.
      return json(
        { success: false, error: 'Não foi possível realizar o cadastro MFA agora.' },
        502,
        action === 'verify',
      );
    }

    const payload: unknown = await upstream.json();
    const data = isRecord(payload) && payload.success === true && isRecord(payload.data) ? payload.data : null;
    if (!data) {
      return json(
        { success: false, error: 'Resposta de cadastro MFA incompleta.' },
        502,
        action === 'verify',
      );
    }

    const secrets = [
      token,
      data.access_token,
      data.refresh_token,
      data.accessToken,
      data.refreshToken,
    ].filter((value): value is string => typeof value === 'string' && value.length > 0);
    const safe = (value: unknown): value is string =>
      typeof value === 'string' && value.length > 0 && !secrets.some((secret) => value.includes(secret));

    if (action === 'setup') {
      const qr = data.qr_code;
      if (!safe(qr) || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(qr)) {
        return json({ success: false, error: 'Resposta de cadastro MFA incompleta.' }, 502);
      }
      return json({ success: true, data: { qr_code: qr } });
    }

    const codes = data.backup_codes;
    if (
      !Array.isArray(codes) ||
      codes.length === 0 ||
      codes.length > 100 ||
      !codes.every((item) => safe(item) && item.length <= 128)
    ) {
      return json({ success: false, error: 'Resposta de cadastro MFA incompleta.' }, 502, true);
    }
    return json({ success: true, data: { backup_codes: codes } }, 200, true);
  } catch {
    console.error('[admin/auth/mfa-enroll] enrollment request failed');
    // A failed confirmation may already have completed in the backend.
    return json(
      { success: false, error: 'Não foi possível realizar o cadastro MFA agora.' },
      502,
      action === 'verify',
    );
  } finally {
    active.delete(activeKey);
  }
}
