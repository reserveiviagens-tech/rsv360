/**
 * ✅ ITEM 10: API de Estornos
 * POST /api/payments/refund
 */

import { NextRequest, NextResponse } from 'next/server';
import { processRefund, getRefundHistory } from '@/lib/mercadopago-boleto-refund-reports';
import { jsonInternalError } from '@/lib/api-error';
import {
  refundHistoryJsonResponse,
  refundJsonResponse,
} from '@/lib/schemas/refund-api-schemas';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const { payment_id, booking_id, amount, reason, refunded_by, refunded_by_email } = body;

    if (!payment_id && !booking_id) {
      return NextResponse.json(
        { success: false, error: 'payment_id ou booking_id é obrigatório' },
        { status: 400 }
      );
    }

    const result = await processRefund(
      payment_id || '',
      booking_id,
      amount,
      reason,
      refunded_by,
      refunded_by_email
    );

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: 'refund_failed' },
        { status: 400 }
      );
    }

    const refundId =
      typeof result.refund_id === 'string' || typeof result.refund_id === 'number'
        ? String(result.refund_id).slice(0, 64)
        : '';
    const refundedAmount =
      typeof result.amount === 'number' && Number.isFinite(result.amount)
        ? result.amount
        : undefined;

    return refundJsonResponse({
      success: true,
      message: 'Reembolso processado com sucesso',
      data: {
        refund_id: refundId,
        amount: refundedAmount,
      },
    });
  } catch (error: unknown) {
    console.error('Erro ao processar reembolso');
    return jsonInternalError(error);
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const bookingId = searchParams.get('booking_id');
    const rawLimit = parseInt(searchParams.get('limit') || '50', 10);
    const limit =
      Number.isFinite(rawLimit) && rawLimit > 0 && rawLimit <= 100 ? rawLimit : 50;

    const history = await getRefundHistory(
      bookingId && /^\d+$/.test(bookingId) ? parseInt(bookingId, 10) : undefined,
      limit
    );

    const rows = Array.isArray(history) ? history : [];
    const data = rows.slice(0, limit).map((row) => {
      const r = row && typeof row === 'object' ? (row as Record<string, unknown>) : {};
      const id =
        typeof r.id === 'string' || typeof r.id === 'number'
          ? String(r.id).slice(0, 64)
          : undefined;
      const amount =
        typeof r.amount === 'number' && Number.isFinite(r.amount) ? r.amount : undefined;
      const status =
        typeof r.status === 'string' ? r.status.slice(0, 48) : undefined;
      return { id, amount, status };
    });

    return refundHistoryJsonResponse({
      success: true,
      data,
    });
  } catch (error: unknown) {
    console.error('Erro ao buscar histórico de estornos');
    return jsonInternalError(error);
  }
}

