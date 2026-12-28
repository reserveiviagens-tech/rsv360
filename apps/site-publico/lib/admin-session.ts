import { verifyAdminToken, type AdminTokenPayload } from '@/lib/admin-token';
import { queryDatabase } from '@/lib/db';

type CurrentUser = {
  role: string | null;
  is_active: boolean | null;
  status: string | null;
};

/** Verify the signed session and the user's current permissions. Node.js runtime only. */
export async function verifyCurrentAdminSession(
  token: string | undefined | null,
): Promise<AdminTokenPayload | null> {
  const payload = await verifyAdminToken(token);
  if (!payload?.sub) return null;
  if (payload.role !== 'admin' && payload.role !== 'manager') return null;

  // The configured administrative password creates a session without a database user.
  if (payload.sub === 'admin') {
    const configured = String(process.env.ADMIN_LOGIN_PASSWORD ?? '').trim();
    return payload.role === 'admin' && configured ? payload : null;
  }

  if (!/^[1-9]\d*$/.test(payload.sub)) return null;
  const id = Number(payload.sub);
  if (!Number.isSafeInteger(id) || id > 2147483647) return null;

  try {
    const rows = await queryDatabase<CurrentUser>(
      `SELECT u.role,
              to_jsonb(u) -> 'is_active' AS is_active,
              to_jsonb(u) ->> 'status' AS status
         FROM users AS u
        WHERE u.id = $1
        LIMIT 1`,
      [id],
    );
    const user = rows[0];
    if (!user) return null;

    if (user.status != null) {
      if (user.status !== 'active') return null;
    } else if (user.is_active != null && user.is_active !== true) {
      return null;
    }

    if (user.role !== payload.role) return null;
    return payload;
  } catch {
    console.error('[admin/session] Unable to verify current user permissions');
    return null;
  }
}
