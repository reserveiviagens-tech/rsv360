/**
 * Canonical API Envelope Contract
 * Formato padrão: { success, data, error, meta }
 * Issue #33: Padronização do contrato API
 */

export interface ApiMeta {
  timestamp: string;
  version?: string;
  [key: string]: unknown;
}

export interface ApiEnvelope<T = unknown> {
  success: boolean;
  data: T | null;
  error: string | null;
  meta: ApiMeta;
}

export function createApiEnvelope<T>(
  data: T | null,
  error: string | null = null,
  meta?: Partial<ApiMeta> & Record<string, unknown>,
): ApiEnvelope<T> {
  return {
    success: error === null,
    data,
    error,
    meta: {
      timestamp: meta?.timestamp || new Date().toISOString(),
      version: meta?.version || '1.0.0',
      ...meta,
    },
  };
}
