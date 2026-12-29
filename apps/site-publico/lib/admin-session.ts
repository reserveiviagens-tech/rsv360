import {
  isValidAdminIdentity,
  normalizeDatabaseUserId,
  verifyAdminToken,
  type AdminTokenPayload,
} from '@/lib/admin-token';
import { queryDatabase } from '@/lib/db';

type CurrentUser = {
  id: unknown;
  role: unknown;
  has_status: unknown;
  has_is_active: unknown;
  status: unknown;
  is_active: unknown;
  email: unknown;
};

export type CurrentDatabaseAdmin = {
  sub: string;
  role: 'admin' | 'manager';
  email?: string;
};

export function normalizeAdminEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function isExplicitlyActive(user: CurrentUser): boolean {
  if (typeof user.has_status !== 'boolean' || typeof user.has_is_active !== 'boolean') return false;
  if (!user.has_status && !user.has_is_active) return false;
  if (user.has_status && user.status !== 'active') return false;
  if (user.has_is_active && user.is_active !== true) return false;
  return true;
}

/** Load the persisted user and confirm current administrative permissions. Node.js only. */
export async function findCurrentDatabaseAdmin(
  id: unknown,
  role: unknown,
): Promise<CurrentDatabaseAdmin | null> {
  const sub = normalizeDatabaseUserId(id);
  if (!sub || (role !== 'admin' && role !== 'manager')) return null;

  try {
    const rows = await queryDatabase<CurrentUser>(
      `SELECT u.id,
              u.role,
              to_jsonb(u) ? 'status' AS has_status,
              to_jsonb(u) ? 'is_active' AS has_is_active,
              to_jsonb(u) -> 'status' AS status,
              to_jsonb(u) -> 'is_active' AS is_active,
              to_jsonb(u) ->> 'email' AS email
         FROM users AS u
        WHERE u.id = $1
        LIMIT 1`,
      [Number(sub)],
    );
    const user = rows?.[0];
    if (!user || normalizeDatabaseUserId(user.id) !== sub) return null;
    if (!isExplicitlyActive(user)) return null;
    if (user.role !== role) return null;

    return {
      sub,
      role,
      email: typeof user.email === 'string' && user.email.trim() ? user.email : undefined,
    };
  } catch {
    console.error('[admin/session] Unable to verify current user permissions');
    return null;
  }
}

/** Verify the signed session and the user's current permissions. Node.js runtime only. */
export async function verifyCurrentAdminSession(
  token: string | undefined | null,
): Promise<AdminTokenPayload | null> {
  const payload = await verifyAdminToken(token);
  if (!isValidAdminIdentity(payload)) return null;

  if (payload.session_origin === 'emergency_admin') {
    const configured = String(process.env.ADMIN_LOGIN_PASSWORD ?? '').trim();
    return configured ? payload : null;
  }

  if (payload.session_origin === 'database') {
    const user = await findCurrentDatabaseAdmin(payload.sub, payload.role);
    return user ? payload : null;
  }

  return null;
}

/** Build a database session only for a persisted, active user with the same role. */
export async function prepareDatabaseAdminSession(user: {
  id?: unknown;
  email?: unknown;
  role?: unknown;
}): Promise<AdminTokenPayload | null> {
  const current = await findCurrentDatabaseAdmin(user.id, user.role);
  if (!current) return null;
  const payload: AdminTokenPayload = {
    sub: current.sub,
    role: current.role,
    session_origin: 'database',
  };
  if (typeof user.email === 'string' && user.email.trim()) {
    payload.email = user.email;
  }
  return payload;
}