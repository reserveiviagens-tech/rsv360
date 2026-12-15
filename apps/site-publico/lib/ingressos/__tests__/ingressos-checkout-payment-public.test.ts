import {
  mapMercadoPagoCardToPublic,
  mapMercadoPagoPixToPublic,
  mercadoPagoPixToPublicHttpResponse,
} from "../ingressos-checkout-payment-public"

describe("ingressos-checkout-payment-public", () => {
  it("whitelist pix — ignora campos extras e sanitiza strings", () => {
    const mapped = mapMercadoPagoPixToPublic({
      id: 999,
      status: "pending",
      status_detail: "pending_waiting_payment",
      qr_code: "000201",
      transaction_amount: 189.5,
      date_created: "2026-01-01T12:00:00.000Z",
      date_of_expiration: "2026-01-01T12:30:00.000Z",
      malicious: "<script>",
      point_of_interaction: { evil: true },
    })

    expect(mapped.success).toBe(true)
    expect(mapped.paymentId).toBe("999")
    expect(mapped.qr_code).toBe("000201")
    expect(mapped).not.toHaveProperty("malicious")
    expect(mapped).not.toHaveProperty("point_of_interaction")
  })

  it("mercadoPagoPixToPublicHttpResponse returns JSON body from coerced fields", async () => {
    const res = mercadoPagoPixToPublicHttpResponse({
      id: 42,
      status: "approved",
      qr_code: "pix",
    })
    expect(res.status).toBe(200)
    const parsed = (await res.json()) as { paymentId: string; success: boolean }
    expect(parsed.success).toBe(true)
    expect(parsed.paymentId).toBe("42")
  })

  it("whitelist card — 3DS só com URL https", () => {
    const mapped = mapMercadoPagoCardToPublic({
      id: "MP-1",
      status: "pending",
      status_detail: "pending_challenge",
      three_ds_info: { external_resource_url: "https://mp.example/challenge" },
    })

    expect(mapped.requires_3ds).toBe(true)
    expect(mapped.three_ds_info?.external_resource_url).toBe(
      "https://mp.example/challenge",
    )
  })
})