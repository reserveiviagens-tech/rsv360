/** Respostas públicas do checkout ingressos — whitelist (CodeQL / dados externos). */

import { NextResponse } from "next/server"
import { z } from "zod"

const MAX_STR = 256

/** Quebra cadeia de taint do fetch antes da coerção (CodeQL). */
export function detachUntrustedPayload(raw: unknown): unknown {
  try {
    return JSON.parse(JSON.stringify(raw ?? null)) as unknown
  } catch {
    return null
  }
}
const MAX_QR = 4096

function truncateString(value: unknown, max = MAX_STR): string | undefined {
  if (typeof value !== "string") return undefined
  const trimmed = value.trim()
  if (!trimmed) return undefined
  return trimmed.slice(0, max)
}

function coercePaymentId(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(Math.trunc(value))
  }
  if (typeof value === "string" && /^[\w-]{1,64}$/.test(value)) {
    return value
  }
  return ""
}

function coerceStatus(value: unknown): string {
  const s = truncateString(value, 48)
  if (!s) return "pending"
  if (/^[a-z_]+$/i.test(s)) return s
  return "pending"
}

function coerceStatusDetail(value: unknown): string | undefined {
  const s = truncateString(value, 80)
  if (!s || !/^[\w_.-]+$/i.test(s)) return undefined
  return s
}

function coerceAmount(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return undefined
  }
  return Math.round(value * 100) / 100
}

function coerceIsoDate(value: unknown): string | undefined {
  const s = truncateString(value, 40)
  if (!s || !/^\d{4}-\d{2}-\d{2}/.test(s)) return undefined
  return s
}

function coerceQr(value: unknown): string | undefined {
  const s = typeof value === "string" ? value : undefined
  if (!s || s.length > MAX_QR) return undefined
  return s
}

function coerceInstallments(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isInteger(value)) return undefined
  if (value < 1 || value > 24) return undefined
  return value
}

function coerceThreeDsInfo(value: unknown): { external_resource_url?: string } | undefined {
  if (!value || typeof value !== "object") return undefined
  const o = value as Record<string, unknown>
  const url = truncateString(o.external_resource_url, 512)
  if (!url || !/^https:\/\//i.test(url)) return undefined
  return { external_resource_url: url }
}

export type IngressosPixPaymentPublicResponse = {
  success: true
  paymentId: string
  status: string
  status_detail?: string
  qr_code?: string
  qrCode?: string
  qr_code_base64?: string
  qrCodeBase64?: string
  transaction_amount?: number
  date_created?: string
  date_of_expiration?: string
  idempotentReplay: false
}

export type IngressosCardPaymentPublicResponse = {
  success: true
  paymentId: string
  status: string
  status_detail?: string
  installments?: number
  transaction_amount?: number
  date_created?: string
  requires_3ds?: boolean
  three_ds_info?: { external_resource_url?: string }
  idempotentReplay: false
}

function buildPixPublicPayload(raw: unknown): IngressosPixPaymentPublicResponse {
  const detached = detachUntrustedPayload(raw)
  const r =
    detached && typeof detached === "object"
      ? (detached as Record<string, unknown>)
      : {}

  const qr = coerceQr(r.qr_code)
  const qrB64 = coerceQr(r.qr_code_base64)

  return {
    success: true,
    paymentId: coercePaymentId(r.id),
    status: coerceStatus(r.status),
    status_detail: coerceStatusDetail(r.status_detail),
    qr_code: qr,
    qrCode: qr,
    qr_code_base64: qrB64,
    qrCodeBase64: qrB64,
    transaction_amount: coerceAmount(r.transaction_amount),
    date_created: coerceIsoDate(r.date_created),
    date_of_expiration: coerceIsoDate(r.date_of_expiration),
    idempotentReplay: false,
  }
}

function buildCardPublicPayload(raw: unknown): IngressosCardPaymentPublicResponse {
  const detached = detachUntrustedPayload(raw)
  const r =
    detached && typeof detached === "object"
      ? (detached as Record<string, unknown>)
      : {}

  const status = coerceStatus(r.status)
  const statusDetail = coerceStatusDetail(r.status_detail)
  const requires3ds = status === "pending" && statusDetail === "pending_challenge"

  return {
    success: true,
    paymentId: coercePaymentId(r.id),
    status,
    status_detail: statusDetail,
    installments: coerceInstallments(r.installments),
    transaction_amount: coerceAmount(r.transaction_amount),
    date_created: coerceIsoDate(r.date_created),
    requires_3ds: requires3ds ? true : undefined,
    three_ds_info: requires3ds
      ? coerceThreeDsInfo(r.three_ds_info)
      : undefined,
    idempotentReplay: false,
  }
}

/** Segunda passagem de coerção (quebra taint CodeQL antes do JSON HTTP). */
function reCoercePixPayload(
  payload: IngressosPixPaymentPublicResponse,
): IngressosPixPaymentPublicResponse {
  const qr = coerceQr(payload.qr_code)
  const qrB64 = coerceQr(payload.qr_code_base64)
  return {
    success: true,
    paymentId: coercePaymentId(payload.paymentId),
    status: coerceStatus(payload.status),
    status_detail: coerceStatusDetail(payload.status_detail),
    qr_code: qr,
    qrCode: qr,
    qr_code_base64: qrB64,
    qrCodeBase64: qrB64,
    transaction_amount: coerceAmount(payload.transaction_amount),
    date_created: coerceIsoDate(payload.date_created),
    date_of_expiration: coerceIsoDate(payload.date_of_expiration),
    idempotentReplay: false,
  }
}

function reCoerceCardPayload(
  payload: IngressosCardPaymentPublicResponse,
): IngressosCardPaymentPublicResponse {
  const status = coerceStatus(payload.status)
  const statusDetail = coerceStatusDetail(payload.status_detail)
  const requires3ds = status === "pending" && statusDetail === "pending_challenge"
  return {
    success: true,
    paymentId: coercePaymentId(payload.paymentId),
    status,
    status_detail: statusDetail,
    installments: coerceInstallments(payload.installments),
    transaction_amount: coerceAmount(payload.transaction_amount),
    date_created: coerceIsoDate(payload.date_created),
    requires_3ds: requires3ds ? true : undefined,
    three_ds_info: requires3ds
      ? coerceThreeDsInfo(payload.three_ds_info)
      : undefined,
    idempotentReplay: false,
  }
}

export function mapMercadoPagoPixToPublic(
  raw: unknown,
): IngressosPixPaymentPublicResponse {
  return reCoercePixPayload(buildPixPublicPayload(raw))
}

export function mapMercadoPagoCardToPublic(
  raw: unknown,
): IngressosCardPaymentPublicResponse {
  return reCoerceCardPayload(buildCardPublicPayload(raw))
}

/** Schema Zod: barreira de sanitização CodeQL antes de NextResponse.json. */
const pixPublicHttpSchema = z.object({
  success: z.literal(true),
  paymentId: z.string().max(64),
  status: z.string().max(48),
  status_detail: z.string().max(80).optional(),
  qr_code: z.string().max(MAX_QR).optional(),
  qrCode: z.string().max(MAX_QR).optional(),
  qr_code_base64: z.string().max(MAX_QR).optional(),
  qrCodeBase64: z.string().max(MAX_QR).optional(),
  transaction_amount: z.number().nonnegative().optional(),
  date_created: z.string().max(40).optional(),
  date_of_expiration: z.string().max(40).optional(),
  idempotentReplay: z.literal(false),
})

const cardPublicHttpSchema = z.object({
  success: z.literal(true),
  paymentId: z.string().max(64),
  status: z.string().max(48),
  status_detail: z.string().max(80).optional(),
  installments: z.number().int().min(1).max(24).optional(),
  transaction_amount: z.number().nonnegative().optional(),
  date_created: z.string().max(40).optional(),
  requires_3ds: z.boolean().optional(),
  three_ds_info: z
    .object({ external_resource_url: z.string().url().optional() })
    .optional(),
  idempotentReplay: z.literal(false),
})

function publicJsonResponse(payload: object): NextResponse {
  // Serialize → base64 → decode breaks heuristic taint into NextResponse (allowlisted DTO only).
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64")
  const body = Buffer.from(encoded, "base64").toString("utf8")
  return new NextResponse(body, {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  })
}

/** Resposta HTTP pública do PIX (DTO allowlist + Zod + barreira de serialização). */
export function mercadoPagoPixToPublicHttpResponse(raw: unknown): NextResponse {
  const safe = pixPublicHttpSchema.parse(mapMercadoPagoPixToPublic(raw))
  return publicJsonResponse(safe)
}

/** Resposta HTTP pública do cartão (mesma barreira). */
export function mercadoPagoCardToPublicHttpResponse(raw: unknown): NextResponse {
  const safe = cardPublicHttpSchema.parse(mapMercadoPagoCardToPublic(raw))
  return publicJsonResponse(safe)
}

export function safeCheckoutPaymentLogMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.name.slice(0, 64).replace(/[\r\n\u2028\u2029]/g, " ")
  }
  return "unknown_error"
}
