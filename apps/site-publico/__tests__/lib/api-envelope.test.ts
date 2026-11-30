/**
 * Issue #33 — Canonical API Envelope Tests
 * Contrato: { data, error, meta }
 */
import { describe, it, expect } from '@jest/globals';
import { apiSuccess, apiError, createApiEnvelope } from '@/lib/api-envelope';
import { jsonInternalErrorEnvelope } from '@/lib/api-error';

describe('Canonical API Envelope (Issue #33)', () => {
  it('createApiEnvelope generates canonical shape for success', () => {
    const payload = { id: 123, name: 'Split Partner' };
    const envelope = createApiEnvelope(payload);

    expect(envelope.data).toEqual(payload);
    expect(envelope.error).toBeNull();
    expect(envelope.meta).toBeDefined();
    expect(typeof envelope.meta.timestamp).toBe('string');
    expect(envelope.meta.version).toBe('1.0.0');
  });

  it('createApiEnvelope generates canonical shape for error', () => {
    const envelope = createApiEnvelope(null, 'Regra não encontrada');

    expect(envelope.data).toBeNull();
    expect(envelope.error).toBe('Regra não encontrada');
    expect(envelope.meta).toBeDefined();
    expect(typeof envelope.meta.timestamp).toBe('string');
  });

  it('apiSuccess returns NextResponse with status 200 and canonical body', async () => {
    const res = apiSuccess({ ok: true, count: 5 });
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data).toEqual({ ok: true, count: 5 });
    expect(body.error).toBeNull();
    expect(body.meta.timestamp).toBeDefined();
  });

  it('apiSuccess preserves custom meta and status code', async () => {
    const res = apiSuccess({ created: true }, { source: 'unit-test' }, { status: 201 });
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.data).toEqual({ created: true });
    expect(body.error).toBeNull();
    expect(body.meta.source).toBe('unit-test');
  });

  it('apiError returns NextResponse with error status and canonical body', async () => {
    const res = apiError('Não autorizado', 401);
    expect(res.status).toBe(401);

    const body = await res.json();
    expect(body.data).toBeNull();
    expect(body.error).toBe('Não autorizado');
    expect(body.meta.timestamp).toBeDefined();
  });

  it('jsonInternalErrorEnvelope returns canonical 500 error envelope', async () => {
    const res = jsonInternalErrorEnvelope(new Error('crash test'), 'test_context');
    expect(res.status).toBe(500);

    const body = await res.json();
    expect(body.data).toBeNull();
    expect(body.error).toBe('Internal server error');
    expect(body.meta.timestamp).toBeDefined();
    expect(body.meta.version).toBe('1.0.0');
  });
});
