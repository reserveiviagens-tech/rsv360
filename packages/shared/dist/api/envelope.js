"use strict";
/**
 * Canonical API Envelope Contract
 * Formato padrão: { success, data, error, meta }
 * Issue #33: Padronização do contrato API
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApiEnvelope = createApiEnvelope;
function createApiEnvelope(data, error = null, meta) {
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
