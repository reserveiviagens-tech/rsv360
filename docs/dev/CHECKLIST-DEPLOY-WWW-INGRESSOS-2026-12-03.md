# Checklist — deploy www `/ingressos` (Host A 70.38.101.239)

> 2026-12-03. Sem secrets. INC1 / 0059 **fora do escopo**.

## Investigação CI PR #641 (2026-12-03)

| Check | Causa-raiz (evidência) | Ação sugerida |
|--------|------------------------|---------------|
| **backend-typecheck** | `server/modules/acomodacoes/import/parse.ts:93-94` — `unknown` → `CellValue` (exceljs) | Patch 2 linhas na branch #641 ou em `main` antes de rebase |
| **Playwright E2E — propostas** | Smoke esperava **401**, recebeu **`Route not found` (404)** no backend — rota de propostas/WS não montada no job CI | Verificar registro de rotas no branch #641 vs `route-smoke`; **fora de ingressos** |
| **CodeQL** | Job `CodeQL` fail no mesmo run — verificar alerta no link do check no PR | Revisar no GitHub Security; pode ser arquivo turismo/auctions |

Re-run após patches: `gh pr checks 641 --repo reserveiviagens-tech/rsv360`.

## Nginx snippet versionado

Arquivo: `docs/ops/nginx-www-ingressos-bff.snippet.conf` (não aplicado no servidor pelo repo).

## Pré-requisitos de merge (PR #641)

- [ ] CI **verde** nos checks bloqueantes: `backend-typecheck`, `CodeQL`, `Playwright E2E — propostas`
- [ ] Revisão humana do **blast radius** (#641 inclui turismo, backend hotels, affiliates — não só ingressos)
- [ ] Alternativa: PR menor só ingressos/UI após merge de fixes de tipo
- [ ] **Não** auto-merge

## Antes do deploy

- [ ] SHA alvo registado (tag `v*` ou `:staging` GHCR pós-merge)
- [ ] Backup compose / imagem anterior (`backups/` no host)
- [ ] `JWT_SECRET` estável no `.env` do frontend **8081**
- [ ] `NEXT_PUBLIC_SITE_URL=https://www.reserveiviagens.com.br`
- [ ] MP: `MERCADO_PAGO_*` no **frontend** (não só backend)
- [ ] Webhook: `MERCADO_PAGO_WEBHOOK_SECRET` + URL no painel MP

## Nginx (ic-nginx) — **obrigatório para checkout**

Hoje no `reserveiviagens.conf` (www):

- `/ingressos` → **8081** (Next site-publico) ✅
- `/api/` (catch-all) → **8080** (backend) ⚠️

Rotas BFF Next que **devem ir para 8081**:

- `/api/ingressos/*`
- `/api/webhooks/mercadopago`

- [ ] Adicionar `location ^~ /api/ingressos` → `127.0.0.1:8081` **antes** de `location ^~ /api/`
- [ ] Adicionar `location ^~ /api/webhooks/mercadopago` → `8081` (se aplicável)
- [ ] `nginx -t` + reload no container `ic-nginx-JedO`
- [ ] **Não** tocar produção DB / migration

## Deploy imagem (Host A atual — stack staging na www)

Containers ativos:

| Serviço | Porta host | Imagem (ex.) |
|---------|------------|----------------|
| Frontend www/staging | **8081** | `ghcr.io/.../frontend:staging` |
| Backend API | **8080** | `ghcr.io/.../backend:staging` |
| S1 B2C | **5000** | `crm-rsv-360-s1:staging` |

- [ ] `docker login ghcr.io`
- [ ] `docker pull ghcr.io/reserveiviagens-tech/rsv360/frontend:staging` (ou tag do release)
- [ ] `docker compose -f docker-compose.staging.yml up -d frontend` (path do projeto no host)
- [ ] Aguardar health

## CD GitHub (`cd-production.yml`) — produção formal

- [ ] Tag `vX.Y.Z` ou `workflow_dispatch` com versão
- [ ] Environment **production** + secrets `PRODUCTION_*`
- [ ] `docker-compose.prod.yml` no `PRODUCTION_PATH` (pode diferir do Host A atual)
- [ ] Backup DB script pré-deploy
- [ ] Health `:80/health` + smoke ingressos

## Pós-deploy smoke

```powershell
.\scripts\smoke-ingressos-checkout-option2.ps1 -BaseUrl 'https://www.reserveiviagens.com.br'
```

- [ ] `GET/POST /api/ingressos/checkout-draft` → **200** (não 500)
- [ ] `/ingressos` UI (deck/VIP se #641 incluída)
- [ ] Opção 3 só após webhook + `TEST-` ou `APP-` conforme ambiente

## Pagamento — não confundir

| Ambiente | MP token | Domínio notification_url |
|----------|----------|---------------------------|
| Sandbox | `TEST-…` | staging HTTPS (sslip.io ou subdomínio) |
| Cobrança real www | `APP-…` | `https://www.reserveiviagens.com.br` |

## Rollback

- [ ] Repor imagem anterior do frontend
- [ ] Restaurar `reserveiviagens.conf.bak` se nginx alterado
- [ ] `docker compose up -d` serviço afetado

## Retomada após www

- [ ] INC1 staging preflight (DB, secrets, backup) — ver `CHECKPOINT-VPS-ICP-SSH-2026-12-02.md`