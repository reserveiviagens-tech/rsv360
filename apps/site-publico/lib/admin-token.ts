import { SignJWT, jwtVerify } from 'jose'

export const ADMIN_SESSION_ORIGINS = ['database', 'emergency_admin'] as const
export type AdminSessionOrigin = (typeof ADMIN_SESSION_ORIGINS)[number]

export interface AdminTokenPayload {
  sub: string
  role: 'admin' | 'manager'
  email?: string
  session_origin: AdminSessionOrigin
}

const ADMIN_TOKEN_MAX_AGE_SECONDS = 60 * 60 * 12
const MAX_USER_ID = 2147483647

/** Normalize a persisted PostgreSQL integer user ID. */
export function normalizeDatabaseUserId(value: unknown): string | null {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value >= 1 && value <= MAX_USER_ID ? String(value) : null
  }
  if (typeof value !== 'string' || !/^[1-9][0-9]{0,9}$/.test(value)) return null
  return Number(value) <= MAX_USER_ID ? value : null
}

/** Validate the complete combination of origin, subject and role. */
export function isValidAdminIdentity(value: unknown): value is AdminTokenPayload {
  if (!value || typeof value !== 'object') return false
  const payload = value as Record<string, unknown>
  if (payload.session_origin === 'database') {
    return (
      typeof payload.sub === 'string' &&
      normalizeDatabaseUserId(payload.sub) !== null &&
      (payload.role === 'admin' || payload.role === 'manager')
    )
  }
  if (payload.session_origin === 'emergency_admin') {
    return payload.sub === 'emergency_admin' && payload.role === 'admin'
  }
  return false
}

function getSecretKey() {
  const secret = process.env.ADMIN_JWT_SECRET
  if (!secret) return null
  return new TextEncoder().encode(secret)
}

export function getAdminTokenMaxAgeSeconds() {
  return ADMIN_TOKEN_MAX_AGE_SECONDS
}

export async function signAdminToken(payload: AdminTokenPayload) {
  const secretKey = getSecretKey()
  if (!secretKey) {
    throw new Error('ADMIN_JWT_SECRET nao configurado')
  }
  if (!isValidAdminIdentity(payload)) {
    throw new Error('Invalid administrative session identity')
  }

  const claims: Record<string, string> = {
    role: payload.role,
    session_origin: payload.session_origin,
  }
  if (typeof payload.email === 'string' && payload.email.trim()) {
    claims.email = payload.email
  }

  return new SignJWT(claims)
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${ADMIN_TOKEN_MAX_AGE_SECONDS}s`)
    .sign(secretKey)
}

export async function verifyAdminToken(token: string | undefined | null): Promise<AdminTokenPayload | null> {
  if (!token) return null
  const secretKey = getSecretKey()
  if (!secretKey) return null

  try {
    const { payload } = await jwtVerify(token, secretKey, {
      algorithms: ['HS256'],
      requiredClaims: ['exp'],
    })
    if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) return null
    if (!isValidAdminIdentity(payload)) return null
    return {
      sub: payload.sub,
      role: payload.role,
      email: typeof payload.email === 'string' && payload.email.trim() ? payload.email : undefined,
      session_origin: payload.session_origin,
    }
  } catch {
    return null
  }
}
