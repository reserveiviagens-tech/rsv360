import { NextRequest } from 'next/server';
import { isValidAdminIdentity, type AdminTokenPayload } from '@/lib/admin-token';
import { verifyCurrentAdminSession } from '@/lib/admin-session';

function extractBearerToken(request: NextRequest): string | null {
  const authHeader = request.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) return authHeader.slice(7).trim();
  const cookie = request.cookies.get('admin_token')?.value;
  return cookie?.trim() || null;
}

const STAFF_ROLES = new Set(['admin', 'manager']);

/** Valida JWT admin nas rotas REST /api/admin/** — roles admin|manager (padrao preview=1). */
export async function verifyAdminApiRequest(
  request: NextRequest
): Promise<AdminTokenPayload | null> {
  const token = extractBearerToken(request);
  if (!token) return null;
  const payload = await verifyCurrentAdminSession(token);
  if (!isValidAdminIdentity(payload) || !STAFF_ROLES.has(payload.role)) return null;
  return {
    sub: payload.sub,
    role: payload.role,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    session_origin: payload.session_origin,
  };
}
