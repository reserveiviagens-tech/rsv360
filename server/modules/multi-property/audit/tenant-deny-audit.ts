/**
 * D4 — structured tenant-deny audit. LGPD: whitelist fields only.
 * Never log email, name, JWT, cookie, body, query, or x-user-id.
 */
import type { Request } from 'express';

export const TENANT_DENY_CODES = [
  'UNAUTHENTICATED',
  'INVALID_PROPERTY_ID',
  'PROPERTY_ACCESS_DENIED',
  'PROPERTY_ROLE_DENIED',
  'PROPERTY_CONTEXT_REQUIRED',
] as const;

export type TenantDenyCode = (typeof TENANT_DENY_CODES)[number];

export type TenantDenyAuditInput = {
  code: TenantDenyCode;
  status: number;
  actorId?: number | null;
  requestedPropertyId?: number | null;
  surface: 'tenant-middleware' | 'properties-routes';
};

function positiveIntOrNull(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw > 0) return raw;
  if (typeof raw === 'string' && /^\d+$/.test(raw)) {
    const parsed = Number(raw);
    if (Number.isSafeInteger(parsed) && parsed > 0) return parsed;
  }
  return null;
}

function requestPath(req: Request): string {
  const raw = typeof req.path === 'string' && req.path.length > 0
    ? req.path
    : String(req.originalUrl || req.url || '');
  const pathOnly = raw.split('?')[0] || '/';
  return pathOnly.slice(0, 200);
}

export function emitTenantDenyAudit(req: Request, input: TenantDenyAuditInput): void {
  const code = TENANT_DENY_CODES.includes(input.code) ? input.code : null;
  if (!code) return;

  const status = Number(input.status);
  const payload = {
    event: 'TENANT_DENY',
    code,
    status: Number.isInteger(status) ? status : null,
    actorId: positiveIntOrNull(input.actorId),
    requestedPropertyId: positiveIntOrNull(input.requestedPropertyId),
    method: typeof req.method === 'string' ? req.method.slice(0, 16) : null,
    path: requestPath(req),
    surface: input.surface,
    timestamp: new Date().toISOString(),
  };

  console.info(`[AUTHZ][TENANT-DENY] ${JSON.stringify(payload)}`);
}
