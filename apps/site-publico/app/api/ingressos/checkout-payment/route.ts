import { NextRequest, NextResponse } from "next/server"
import { mercadoPagoService } from "@/lib/mercadopago"
import {
  jsonIngressosPaymentPublicResponse,
  mapMercadoPagoCardToPublic,
  mapMercadoPagoPixToPublic,
} from "@/lib/ingressos/ingressos-checkout-payment-public"

type PaymentMethod = "pix" | "card"

function parsePaymentMethod(value: unknown): PaymentMethod | null {
  return value === "pix" || value === "card" ? value : null
}

function parseDraftId(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (trimmed.length < 1 || trimmed.length > 64) return null
  if (!/^[\w-]+$/.test(trimmed)) return null
  return trimmed
}

function parseVisitDateIso(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return null
  return trimmed.slice(0, 32)
}

function parseSubtotal(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return 0
  }
  return Math.min(Math.round(value * 100) / 100, 1_000_000)
}

function parseEmail(value: unknown): string {
  if (typeof value !== "string") return ""
  return value.trim().slice(0, 254)
}

function parseName(value: unknown): string {
  if (typeof value !== "string") return ""
  return value.trim().slice(0, 120)
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()

    const draftId = parseDraftId(body.draftId)
    const visitDateIso = parseVisitDateIso(body.visitDateIso)
    const paymentMethod = parsePaymentMethod(body.paymentMethod)

    if (!draftId || !visitDateIso) {
      return NextResponse.json(
        { success: false, error: "draftId e visitDateIso são obrigatórios" },
        { status: 400 },
      )
    }

    if (!paymentMethod) {
      return NextResponse.json(
        { success: false, error: "Método de pagamento inválido (pix ou card)" },
        { status: 400 },
      )
    }

    const subtotal = parseSubtotal(body.subtotal)
    const ownerEmail = parseEmail(body.ownerEmail)
    const ownerName = parseName(body.ownerName)
    const installments =
      typeof body.installments === "number" && body.installments >= 1
        ? Math.min(24, Math.floor(body.installments))
        : 1
    const cardToken =
      typeof body.cardToken === "string" ? body.cardToken.slice(0, 512) : ""

    if (paymentMethod === "pix") {
      const pixPaymentData = {
        transaction_amount: subtotal,
        description: "Pagamento de ingressos - reservaiviagens.com.br",
        payment_method_id: "pix" as const,
        payer: {
          email: ownerEmail,
          first_name: ownerName,
          last_name: "",
        },
        metadata: {
          booking_code: draftId,
          booking_id: Date.now(),
        },
        notification_url: `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"}/api/webhooks/mercadopago`,
      }

      const pixResult =
        await mercadoPagoService.createPixPayment(pixPaymentData)

      return jsonIngressosPaymentPublicResponse(
        mapMercadoPagoPixToPublic(pixResult),
      )
    }

    const cardPaymentData = {
      transaction_amount: subtotal,
      description: "Pagamento de ingressos - reservaiviagens.com.br",
      payment_method_id: "credit_card" as const,
      installments,
      token: cardToken,
      payer: {
        email: ownerEmail,
      },
      metadata: {
        booking_code: draftId,
        booking_id: Date.now(),
      },
      notification_url: `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"}/api/webhooks/mercadopago`,
    }

    const cardResult =
      await mercadoPagoService.createCardPayment(cardPaymentData)

    return jsonIngressosPaymentPublicResponse(
      mapMercadoPagoCardToPublic(cardResult),
    )
  } catch {
    console.error("[ingressos checkout-payment] payment_failed")
    return NextResponse.json(
      { success: false, error: "Erro interno no pagamento" },
      { status: 500 },
    )
  }
}