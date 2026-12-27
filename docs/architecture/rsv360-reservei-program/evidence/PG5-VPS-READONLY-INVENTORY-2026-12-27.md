# PG5 — Inventário read-only do VPS de staging

**Coleta:** 2026-12-27, a partir de 12:39:39 UTC  
**Diretório:** `/opt/rsv360-staging`  
**Referência:** `main` = `3ebf9d339f23ba00d62e9b85bd041234316ddc43`  
**TSV:** [pg5-validation-vps-readonly-inventory.tsv](pg5-validation-vps-readonly-inventory.tsv)

Não houve `git fetch`, `git pull`, reset, deploy, restart, substituição de arquivos ou migration no VPS. Os comandos Git usaram `GIT_OPTIONAL_LOCKS=0`.

## 1. Checkout

| Item | Valor |
|------|-------|
| HEAD | `94c2ba7cc83e93f8e6d845e68ac5ad92f2f5e791`, branch `main` |
| `origin/main` registrado no VPS | `b0f2b1f4f2eb8be853877a0f42d4d9bf659a4942` (referência antiga) |
| Distância até `main` atual, calculada localmente | 0 commits à frente, **294 commits atrás** |
| Diferença entre árvores | 675 arquivos alterados |
| Working tree | 172 entradas: 128 arquivos rastreados modificados e 44 entradas não rastreadas |
| Diferenças ignorando CRLF | 10 arquivos, 249 inserções e 17 remoções |

A maior parte dos arquivos marcados como modificados difere apenas pelo final de linha. Os 10 arquivos com outras alterações em relação ao HEAD do VPS são:

- `apps/turismo/components/AppSidebar.tsx`
- `apps/turismo/components/anfitriao/AnfitriaoHostNav.tsx`
- `apps/turismo/pages/accommodations/enterprises/new.tsx`
- `apps/turismo/src/components/accommodations/EnterpriseForm.tsx`
- `apps/turismo/src/components/leiloes/LeilaoForm.tsx`
- `backend/drizzle/meta/_journal.json`
- `backend/server/modules/payments/services/refund.service.ts`
- `backend/src/db/schema/index.ts`
- `server/app.ts`
- `server/modules/cms/index.ts`

Entre os não rastreados estão as migrations 0069–0072, código de home sections e parceiros, overrides de Compose e cópias de backup, incluindo uma cópia de arquivo de ambiente. O conteúdo dessas cópias não foi lido.

## 2. Comparação dos arquivos

| Arquivo | Host VPS | Container `rsv360-staging-backend` | Classificação |
|---------|----------|------------------------------------|---------------|
| 0069 | Igual ao arquivo aplicado | Igual ao arquivo aplicado | MATCH com o aplicado; difere do blob Git somente por CRLF |
| 0070 | Igual ao arquivo aplicado | Igual ao arquivo aplicado | MATCH com o aplicado; difere do blob Git somente por CRLF |
| 0071 | Igual ao arquivo aplicado | Igual ao arquivo aplicado | MATCH com o aplicado; difere do blob Git somente por CRLF |
| 0072 | Igual ao arquivo aplicado | Igual ao arquivo aplicado | MATCH com o aplicado; difere do blob Git somente por CRLF |
| `_journal.json` | Igual a `main` | Igual a `main` | MATCH |
| `backend/scripts/migrate.mjs` | Igual a `main` | Igual a `main` | MATCH |
| `docker-compose.staging.yml` | Igual ao checkout antigo `94c2ba7`; diferente de `main` atual | — | EXPECTED_DRIFT decorrente do checkout antigo |

## 3. Containers

| Container | Imagem | Estado |
|-----------|--------|--------|
| `rsv360-staging-backend` | `ghcr.io/reserveiviagens-tech/rsv360/backend:staging` | Up 3 days, healthy |
| `rsv360-staging-frontend` | `ghcr.io/reserveiviagens-tech/rsv360/frontend:staging` | Up 3 days, healthy |
| `rsv360-staging-postgres` | `pgvector/pgvector:pg16` | Up 3 days, healthy |
| `rsv360-staging-redis` | `redis:7-alpine` | Up 3 days, healthy |
| `rsv360-staging-turismo` | `rsv360/turismo:home-sections` | Up 3 days, healthy |
| `rsv360-staging-guest` | `rsv360/guest:9f0dfdd9` | Up 3 days, healthy |
| `rsv360-staging-admin` | `rsv360/admin:9f0dfdd9` | Up 3 days, healthy |
| `crm-rsv-360-s1` | `crm-rsv-360-s1:staging` | Up 3 days |
| `ic-nginx-JedO` | `icontainer/nginx:1.30.3` | Up 3 days, healthy |
| `rsv360-site-publico` | `icontainer/node:24.2.0` | Exited (124), 8 weeks ago |

O backend usa a imagem `sha256:997ecd7a8a67d9a2c6f3029766fa26675de796dc81a904332a37bbbe20751ac1`. Não foi determinado qual commit gerou a aplicação em execução: **INCONCLUSIVE**. A igualdade dos arquivos de migration não comprova que o código da aplicação esteja alinhado com `main`.

O diretório residual `/tmp/pg5-drill-backend` ainda existe no VPS. Ele é separado do checkout operacional e não foi removido nesta coleta.

## 4. Classificação geral

| Item | Classificação |
|------|---------------|
| Conteúdo das migrations 0069–0072, journal e script de migration | MATCH |
| Checkout Git do VPS | UNEXPECTED_DRIFT |
| Alterações locais de aplicação e arquivos não rastreados | UNEXPECTED_DRIFT; preservar até revisão |
| Diferenças apenas de CRLF | EXPECTED_DRIFT |
| Compose do host | EXPECTED_DRIFT em relação ao checkout antigo |
| Código da aplicação dentro das imagens | INCONCLUSIVE |

## 5. Plano de reconciliação proposto — não executado

1. Obter autorização específica e definir uma janela de manutenção.
2. Criar backup novo do banco e preservar, fora do Git, uma cópia das alterações locais e dos arquivos não rastreados do VPS. Guardar cópias de configuração em local com acesso restrito.
3. Comparar cada alteração local com `main` e decidir com o Owner o que incorporar, preservar ou descartar.
4. Identificar os commits das imagens em execução e registrar os identificadores para rollback.
5. Definir a política de finais de linha das migrations antes de sincronizar, para não gerar divergência artificial no tracking.
6. Em janela autorizada, atualizar o checkout sem sobrescrever arquivos não revisados. As migrations 0069–0072 já existem como não rastreadas no VPS e podem impedir uma atualização direta.
7. Executar preflight read-only e confirmar que nenhuma migration será reaplicada indevidamente.
8. Reconstruir ou publicar imagens somente com autorização de deploy separada.
9. Validar saúde dos serviços, isolamento entre tenants e hashes após a atualização.
10. Em caso de falha, restaurar o checkout, as alterações locais preservadas e as imagens anteriores. Restore de banco somente com autorização específica.

A reconciliação do VPS permanece separada da decisão documental do Gate 4.
