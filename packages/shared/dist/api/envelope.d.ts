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
export declare function createApiEnvelope<T>(data: T | null, error?: string | null, meta?: Partial<ApiMeta> & Record<string, unknown>): ApiEnvelope<T>;
