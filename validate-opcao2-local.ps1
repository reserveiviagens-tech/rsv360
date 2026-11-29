# ============================================
# VALIDAÇÃO LOCAL DA OPÇÃO 2 - CHECKOUT PIX/CARTÃO
# ============================================

$env:MERCADOPAGO_ACCESS_TOKEN = "TEST-PUBLIC-TOKEN-EXAMPLE"
$env:MERCADO_PAGO_PUBLIC_KEY = "TEST-PUBLIC-KEY-EXAMPLE"
$env:MERCADO_PAGO_WEBHOOK_SECRET = "TEST-WEBHOOK-SECRET-EXAMPLE"

$baseUrl = "http://localhost:3010"
$visitDate = (Get-Date).AddDays(7).ToString("yyyy-MM-dd")
$draftKey = "local-draft-$([guid]::NewGuid().ToString('N'))"
$pixKey = "local-pix-$([guid]::NewGuid().ToString('N'))"
$cardKey = "local-card-$([guid]::NewGuid().ToString('N'))"

Write-Host "1. Verificando servidor local em $baseUrl ..." -ForegroundColor Cyan
try {
    $null = Invoke-WebRequest -Uri "$baseUrl/api/health" -Method Get -UseBasicParsing -TimeoutSec 10
} catch {
    Write-Host "Servidor em $baseUrl não respondeu. Inicie o site-publico em outro terminal com:" -ForegroundColor Red
    Write-Host "  Set-Location 'C:\Users\RSV 360\Documents\rsv360\apps\site-publico'; npx next dev --port 3010" -ForegroundColor Yellow
    exit 1
}

# 2. Rascunho idempotente (1a chamada = 201, 2a chamada = 200 replay)
$draftBody = @{
    visitDateIso = $visitDate
    lines = @(
        @{
            ticketId  = "hot-park-adulto"
            label     = "Hot Park - Adulto"
            qty       = 1
            unitPrice = 189
        }
    )
    subtotal   = 189
    totalItems = 1
} | ConvertTo-Json -Depth 4

$d1 = Invoke-RestMethod -Uri "$baseUrl/api/ingressos/checkout-draft" -Method Post -ContentType "application/json" -Headers @{ "Idempotency-Key" = $draftKey } -Body $draftBody
$d2 = Invoke-RestMethod -Uri "$baseUrl/api/ingressos/checkout-draft" -Method Post -ContentType "application/json" -Headers @{ "Idempotency-Key" = $draftKey } -Body $draftBody

Write-Host "Draft 1 ID: $($d1.draftId) | Draft 2 ID (Replay): $($d2.draftId)" -ForegroundColor Green

# 3. Cobrança Pix
$pixBody = @{
    draftId       = $d1.draftId
    visitDateIso  = $visitDate
    paymentMethod = "pix"
    ownerName     = "Teste Cliente Pix"
    ownerEmail    = "teste.pix@reserveiviagens.com.br"
    subtotal      = 189
} | ConvertTo-Json -Depth 4

$pixResp = Invoke-RestMethod -Uri "$baseUrl/api/ingressos/checkout-payment" -Method Post -ContentType "application/json" -Headers @{ "Idempotency-Key" = $pixKey } -Body $pixBody
Write-Host "Pix -> ID: $($pixResp.paymentId) | Status: $($pixResp.status) | QR: $([bool]$pixResp.qrCode)" -ForegroundColor Cyan

# 4. Cobrança Cartão (chave idempotente própria)
$cardBody = @{
    draftId       = $d1.draftId
    visitDateIso  = $visitDate
    paymentMethod = "card"
    ownerName     = "Teste Cliente Cartão"
    ownerEmail    = "teste.cartao@reserveiviagens.com.br"
    installments  = 1
    cardToken     = "test_token_mercado_pago"
    subtotal      = 189
} | ConvertTo-Json -Depth 4

$cardResp = Invoke-RestMethod -Uri "$baseUrl/api/ingressos/checkout-payment" -Method Post -ContentType "application/json" -Headers @{ "Idempotency-Key" = $cardKey } -Body $cardBody
Write-Host "Cartão -> ID: $($cardResp.paymentId) | Status: $($cardResp.status) | Parcelas: $($cardResp.installments)" -ForegroundColor Yellow

Write-Host "`n✅ Validação local concluída. Salva-Vendas WhatsApp: https://wa.me/5564993197555" -ForegroundColor Green
