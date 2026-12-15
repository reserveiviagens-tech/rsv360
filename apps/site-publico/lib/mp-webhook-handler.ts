import { NextResponse } from 'next/server';
import { queryDatabase as defaultQueryDatabase } from '@/lib/db';
import { sendPaymentConfirmed as defaultSendPaymentConfirmed } from '@/lib/email';
import { processWebhookEvent as defaultProcessWebhookEvent } from '@/lib/mercadopago-enhanced';
import { authorizeMercadoPagoWebhook, isAlreadyProcessedWebhook } from '@/lib/mp-webhook-auth';
import { isMpApiUnavailableError } from '@/lib/mp-payment-lookup';

export type MpWebhookHandleInput = {
  xSignature: string | undefined;
  xRequestId: string | undefined;
  dataIdFromQuery: string | undefined;
  body: Record<string, unknown>;
  nowMs?: number;
};

export type MpWebhookHandlerDeps = {
  queryDatabase: typeof defaultQueryDatabase;
  processWebhookEvent: typeof defaultProcessWebhookEvent;
  sendPaymentConfirmed: typeof defaultSendPaymentConfirmed;
  onPropostaPaid?: (propostaId: number, paymentId: string) => Promise<void>;
};

const defaultDeps: MpWebhookHandlerDeps = {
  queryDatabase: defaultQueryDatabase,
  processWebhookEvent: defaultProcessWebhookEvent,
  sendPaymentConfirmed: defaultSendPaymentConfirmed,
};

/**
 * Core Next MP webhook handler — HMAC obrigatório + idempotência via webhook_logs
 * (UNIQUE webhook_id). Replay assinado → 200 sem processWebhookEvent / e-mail.
 *
 * PR-02c: lookup API fail-closed → 503 (reentrega nativa do MP); não marca processed.
 * Não delega ao Express: notification_url do site-publico aponta só para esta rota.
 */
export async function handleMercadoPagoWebhook(
  input: MpWebhookHandleInput,
  deps: Partial<MpWebhookHandlerDeps> = {},
): Promise<NextResponse> {
  const { queryDatabase, processWebhookEvent, sendPaymentConfirmed } = {
    ...defaultDeps,
    ...deps,
  };

  try {
    const auth = authorizeMercadoPagoWebhook({
      xSignature: input.xSignature,
      xRequestId: input.xRequestId,
      dataIdFromQuery: input.dataIdFromQuery,
      secret: process.env.MERCADO_PAGO_WEBHOOK_SECRET,
      nowMs: input.nowMs,
    });

    if (!auth.ok) {
      console.warn(
        JSON.stringify({
          level: 'warn',
          event: 'mp_webhook_auth_failed',
          surface: 'site-publico',
          code: auth.code,
          hasSignature: Boolean(input.xSignature),
          hasRequestId: Boolean(input.xRequestId),
          hasDataIdQuery: Boolean(input.dataIdFromQuery),
        }),
      );
      return NextResponse.json({ received: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = input.body;
    const webhookId =
      (body.id as string | number | undefined) ??
      (body.data as { id?: string | number } | undefined)?.id;

    if (webhookId) {
      try {
        const existingWebhook = await queryDatabase(
          `SELECT id FROM webhook_logs WHERE webhook_id = $1 AND processed = TRUE`,
          [webhookId.toString()],
        );

        if (isAlreadyProcessedWebhook(existingWebhook)) {
          return NextResponse.json({
            received: true,
            duplicate: true,
            message: 'Already processed',
          });
        }
      } catch {
        // tabela pode não existir
      }
    }

    const type = (body.type as string | undefined) || (body.action as string | undefined);
    const result = await processWebhookEvent(String(type || 'unknown'), body);

    if (!result.processed) {
      const duplicate = result.reason === 'Already processed';
      return NextResponse.json({
        received: true,
        processed: false,
        duplicate,
        reason: result.reason,
      });
    }

    if (type === 'payment' && result.payment_status === 'paid') {
      const paymentId = (body.data as { id?: string | number } | undefined)?.id;

      if (paymentId) {
        const payments = await queryDatabase(
          'SELECT booking_id, metadata FROM payments WHERE gateway_transaction_id = $1',
          [paymentId.toString()],
        );

        if (payments.length > 0) {
          const paymentRow = payments[0];

          // Reconciliação automática de proposta vinculada
          const payMeta =
            typeof paymentRow.metadata === 'string'
              ? JSON.parse(paymentRow.metadata)
              : paymentRow.metadata || {};
          const rawPropostaId =
            payMeta?.propostaId ??
            payMeta?.proposta_id ??
            (body.data as { metadata?: Record<string, unknown> } | undefined)?.metadata?.proposta_id ??
            (body.data as { metadata?: Record<string, unknown> } | undefined)?.metadata?.propostaId;

          const propostaId = Number(rawPropostaId);
          if (Number.isFinite(propostaId) && propostaId > 0) {
            try {
              if (deps.onPropostaPaid) {
                await deps.onPropostaPaid(propostaId, paymentId.toString());
              } else {
                // Atualizar proposta no Postgres diretamente para status 'paid'
                await queryDatabase(
                  `UPDATE propostas SET status = 'paid', updated_at = CURRENT_TIMESTAMP WHERE id = $1 AND status != 'paid'`,
                  [propostaId],
                );
              }
            } catch (propError) {
              console.error('[webhook-mp] Falha na reconciliação de proposta:', propError);
            }
          }

          if (paymentRow.booking_id) {
            const booking = await queryDatabase(
              `SELECT booking_code, item_name, customer_name, customer_email, total, payment_method 
               FROM bookings WHERE id = $1`,
              [paymentRow.booking_id],
            );

            if (booking.length > 0) {
              const bookingData = booking[0];
              try {
                await sendPaymentConfirmed({
                  code: bookingData.booking_code,
                  guestName: bookingData.customer_name,
                  guestEmail: bookingData.customer_email,
                  propertyName: bookingData.item_name,
                  amount: parseFloat(bookingData.total),
                  paymentMethod: bookingData.payment_method || 'pix',
                });
              } catch (emailError) {
                console.error('Erro ao enviar email de pagamento confirmado:', emailError);
              }
            }
          }
        }
      }
    }

    return NextResponse.json({ received: true, processed: true, duplicate: false });
  } catch (error: unknown) {
    if (isMpApiUnavailableError(error)) {
      console.error(
        JSON.stringify({
          level: 'error',
          event: 'mp_webhook_fail_closed',
          surface: 'site-publico',
          message: error.message,
        }),
      );
      return NextResponse.json(
        { received: false, error: 'upstream_unavailable' },
        { status: 503 },
      );
    }
    const message = error instanceof Error ? error.message : 'webhook_error';
    console.error('Erro ao processar webhook:', message);
    return NextResponse.json({ received: true, error: 'processing_error' });
  }
}
