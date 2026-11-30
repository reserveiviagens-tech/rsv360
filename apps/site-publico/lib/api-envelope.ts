/**
 * API Envelope Helpers para Next.js App Router (Route Handlers)
 * Issue #33 — Marketplace Envelope: padronizar contrato API { success, data, error, meta }
 */

import { NextResponse } from 'next/server';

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
  const safeError = typeof error === 'string' ? error.slice(0, 500) : null;
  return {
    success: safeError === null,
    data,
    error: safeError,
    meta: {
      timestamp: meta?.timestamp || new Date().toISOString(),
      version: meta?.version || '1.0.0',
      ...meta,
    },
  };
}

/**
 * Resposta de sucesso no contrato canônico { success: true, data: T, error: null, meta }
 */
export function apiSuccess<T>(
  data: T,
  meta?: Partial<ApiMeta> & Record<string, unknown>,
  init?: ResponseInit,
): NextResponse<ApiEnvelope<T>> {
  const envelope = createApiEnvelope(data, null, meta);
  const status = init?.status ?? 200;
  return new NextResponse(JSON.stringify(envelope), {
    status,
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(init?.headers || {}),
    },
  }) as NextResponse<ApiEnvelope<T>>;
}

/**
 * Resposta de erro no contrato canônico { success: false, data: null, error: string, meta }
 */
export function apiError(
  error: string,
  status: number = 400,
  meta?: Partial<ApiMeta> & Record<string, unknown>,
  init?: Omit<ResponseInit, 'status'>,
): NextResponse<ApiEnvelope<null>> {
  const safeMessage = typeof error === 'string' ? error.slice(0, 500) : 'Erro na requisição';
  const envelope = createApiEnvelope(null, safeMessage, meta);
  return new NextResponse(JSON.stringify(envelope), {
    status,
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(init?.headers || {}),
    },
  }) as NextResponse<ApiEnvelope<null>>;
}
