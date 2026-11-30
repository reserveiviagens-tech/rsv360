import crypto from 'crypto';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { buildMpWebhookManifest, normalizeMpDataId } from '@rsv360/shared';
import { handleMercadoPagoWebhook } from '@/lib/mp-webhook-handler';

const TEST_SECRET = 'pr02c-mp-webhook-test-secret';

function sign(dataId: string, requestId: string, ts: number, secret = TEST_SECRET) {
  const id = normalizeMpDataId(dataId)!;
  const manifest = buildMpWebhookManifest({ dataId: id, requestId, ts: String(ts) });
  const v1 = crypto.createHmac('sha256', secret).update(manifest).digest('hex');
  return { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': requestId };
}

describe('Fase 4 — Webhook MP reconciliação de proposta paga', () => {
  const prevSecret = process.env.MERCADO_PAGO_WEBHOOK_SECRET;

  beforeEach(() => {
    process.env.MERCADO_PAGO_WEBHOOK_SECRET = TEST_SECRET;
    jest.clearAllMocks();
  });

  afterAll(() => {
    if (prevSecret === undefined) delete process.env.MERCADO_PAGO_WEBHOOK_SECRET;
    else process.env.MERCADO_PAGO_WEBHOOK_SECRET = prevSecret;
  });

  it('aciona onPropostaPaid quando o pagamento possui metadata com proposta_id', async () => {
    const now = Date.now();
    const dataId = 'pay-prop-100';
    const signed = sign(dataId, 'req-prop-1', now);

    const onPropostaPaidSpy = jest.fn(async () => undefined);
    const queryDatabase = jest.fn(async (sql: string, params?: unknown[]) => {
      if (sql.includes('webhook_logs')) return [];
      if (sql.includes('SELECT booking_id, metadata FROM payments')) {
        return [{ booking_id: null, metadata: { proposta_id: 42 } }];
      }
      return [];
    });

    const res = await handleMercadoPagoWebhook(
      {
        xSignature: signed['x-signature'],
        xRequestId: signed['x-request-id'],
        dataIdFromQuery: dataId,
        body: {
          id: 'evt-prop-1',
          type: 'payment',
          data: { id: dataId, status: 'approved' },
        },
        nowMs: now,
      },
      {
        queryDatabase: queryDatabase as never,
        processWebhookEvent: jest.fn(async () => ({ processed: true, payment_status: 'paid' })) as never,
        sendPaymentConfirmed: jest.fn(async () => true) as never,
        onPropostaPaid: onPropostaPaidSpy,
      },
    );

    expect(res.status).toBe(200);
    expect(onPropostaPaidSpy).toHaveBeenCalledWith(42, 'pay-prop-100');
  });

  it('executa UPDATE em propostas quando onPropostaPaid não é injetado explicitamente', async () => {
    const now = Date.now();
    const dataId = 'pay-prop-200';
    const signed = sign(dataId, 'req-prop-2', now);

    const executedQueries: Array<{ sql: string; params?: unknown[] }> = [];
    const queryDatabase = jest.fn(async (sql: string, params?: unknown[]) => {
      executedQueries.push({ sql, params });
      if (sql.includes('webhook_logs')) return [];
      if (sql.includes('SELECT booking_id, metadata FROM payments')) {
        return [{ booking_id: null, metadata: { propostaId: 99 } }];
      }
      return [];
    });

    const res = await handleMercadoPagoWebhook(
      {
        xSignature: signed['x-signature'],
        xRequestId: signed['x-request-id'],
        dataIdFromQuery: dataId,
        body: {
          id: 'evt-prop-2',
          type: 'payment',
          data: { id: dataId, status: 'approved' },
        },
        nowMs: now,
      },
      {
        queryDatabase: queryDatabase as never,
        processWebhookEvent: jest.fn(async () => ({ processed: true, payment_status: 'paid' })) as never,
        sendPaymentConfirmed: jest.fn(async () => true) as never,
      },
    );

    expect(res.status).toBe(200);
    const updatePropostaQuery = executedQueries.find((q) => q.sql.includes('UPDATE propostas SET status'));
    expect(updatePropostaQuery).toBeDefined();
    expect(updatePropostaQuery?.params).toEqual([99]);
  });
});
