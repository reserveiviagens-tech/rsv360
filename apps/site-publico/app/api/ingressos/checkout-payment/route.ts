import { NextRequest, NextResponse } from 'next/server';
import { mercadoPagoService } from '@/lib/mercadopago';

interface PaymentRequest {
  draftId: string;
  visitDateIso: string;
  paymentMethod: 'pix' | 'card';
  ownerEmail?: string;
  ownerName?: string;
  subtotal?: number;
  installments?: number;
  cardToken?: string;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { draftId, visitDateIso, paymentMethod, ownerEmail, ownerName, subtotal, installments, cardToken } =
      body as PaymentRequest;

    if (!draftId || !visitDateIso) {
      return NextResponse.json(
        { success: false, error: 'draftId e visitDateIso sÃ£o obrigatÃ³rios' },
        { status: 400 }
      );
    }

    if (paymentMethod !== 'pix' && paymentMethod !== 'card') {
      return NextResponse.json(
        { success: false, error: ' MÃ©todo de pagamento invÃ¡lido (pix ou card)' },
        { status: 400 }
      );
    }

    const idempotencyKey = body.idempotencyKey || `${draftId}-${Date.now()}`;

    if (paymentMethod === 'pix') {
      const pixPaymentData = {
        transaction_amount: subtotal || 0,
        description: 'Pagamento de ingressos - reservaiviagens.com.br',
        payment_method_id: 'pix' as const,
        payer: {
          email: ownerEmail || '',
          first_name: ownerName || '',
          last_name: '',
        },
        metadata: {
          booking_code: draftId,
          booking_id: Date.now(),
        },
        notification_url: `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/api/webhooks/mercadopago`,
      };

      const pixResult = await mercadoPagoService.createPixPayment(pixPaymentData);

      return NextResponse.json({
        success: true,
        paymentId: pixResult.id,
        status: pixResult.status,
        status_detail: pixResult.status_detail,
        qr_code: pixResult.qr_code,
        qrCode: pixResult.qr_code,
        qr_code_base64: pixResult.qr_code_base64,
        qrCodeBase64: pixResult.qr_code_base64,
        transaction_amount: pixResult.transaction_amount,
        date_created: pixResult.date_created,
        date_of_expiration: pixResult.date_of_expiration,
        idempotentReplay: false,
      });
    }

    if (paymentMethod === 'card') {
      const cardPaymentData = {
        transaction_amount: subtotal || 0,
        description: 'Pagamento de ingressos - reservaiviagens.com.br',
        payment_method_id: 'credit_card' as const,
        installments: installments || 1,
        token: cardToken || '',
        payer: {
          email: ownerEmail || '',
          identification: '',
        },
        metadata: {
          booking_code: draftId,
          booking_id: Date.now(),
        },
        notification_url: `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/api/webhooks/mercadopago`,
      };

      const cardResult = await mercadoPagoService.createCardPayment(cardPaymentData);

      return NextResponse.json({
        success: true,
        paymentId: cardResult.id,
        status: cardResult.status,
        status_detail: cardResult.status_detail,
        installments: cardResult.installments,
        transaction_amount: cardResult.transaction_amount,
        date_created: cardResult.date_created,
        requires_3ds: cardResult.requires_3ds,
        three_ds_info: cardResult.three_ds_info,
        idempotentReplay: false,
      });
    }

    return NextResponse.json(
      { success: false, error: ' MÃ©todo de pagamento nÃ£o suportado' },
      { status: 400 }
    );
  } catch (error: any) {
    console.error('Erro no checkout-payment:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Erro interno no pagamento' },
      { status: 500 }
    );
  }
}
