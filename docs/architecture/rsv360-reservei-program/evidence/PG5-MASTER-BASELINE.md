# PG5 — Baseline do Plano Mestre (Onda 1)

**Data da coleta:** 2026-12-27  
**Referência:** `origin/main` = `3ebf9d339f23ba00d62e9b85bd041234316ddc43` (#680)  
**Modo:** inventário somente leitura. A única criação local foi uma worktree isolada para documentar o resultado.

## 1. Git e GitHub

| Item | Estado observado |
|------|------------------|
| Worktree anterior | `c:\Users\RSV 360\Documents\rsv360-pg5-tracking`, branch `evidence/pg5-gate4-drill-2026-12-27`, HEAD `bf2b315e` |
| Alterações staged/unstaged | Nenhuma na worktree anterior |
| WIP não rastreado | 12 arquivos: 2 `.pr-body-*`, 7 scripts auxiliares em `backend/scripts/`, 3 documentos em `evidence/`. Preservados e excluídos desta entrega |
| Arquivos ignorados relevantes | `docs/architecture/rsv360-reservei-program/evidence/backups/`, contendo dumps locais |
| Worktree desta entrega | `c:\Users\RSV 360\Documents\rsv360-pg5-master`, branch `evidence/pg5-master-wave1`, criada a partir de `3ebf9d33` |
| Worktree principal | `c:\Users\RSV 360\Documents\rsv360`, branch `feat/pacr-d1-d2-d3-architecture`, HEAD `ae6c29cb`; preservada |
| Outras worktrees | 28 worktrees no total antes da criação desta; as demais pertencem a outras frentes e não foram alteradas |
| Branches | 273 locais (incluindo a nova) e 310 referências remotas locais |
| Plano mestre anterior | Nenhum `MASTER-MEGA-PLAN` do programa RSV360 + Reservei Viagens encontrado em `main`; o programa continha README, roadmap e documentos de governança |

PRs integrados do PG-5:

| PR | Conteúdo |
|----|----------|
| [#671](https://github.com/reserveiviagens-tech/rsv360/pull/671) | Tracking Drizzle, preflight e documentação do programa |
| [#672](https://github.com/reserveiviagens-tech/rsv360/pull/672) | DDL 0070 de membership |
| [#673](https://github.com/reserveiviagens-tech/rsv360/pull/673) | Membership SQL-first e remoção do fallback `propertyId=1` |
| [#674](https://github.com/reserveiviagens-tech/rsv360/pull/674) | AuthorizedContext e `enterprise_users` |
| [#675](https://github.com/reserveiviagens-tech/rsv360/pull/675) | Relacionamento de clientes, testes IDOR e preparação RLS 2a |
| [#677](https://github.com/reserveiviagens-tech/rsv360/pull/677) | Validação read-only pré-ops |
| [#678](https://github.com/reserveiviagens-tech/rsv360/pull/678) | Evidências pós-ops (`33f1a744`) |
| [#679](https://github.com/reserveiviagens-tech/rsv360/pull/679) | Restore efêmero (`f65519a7`) |
| [#680](https://github.com/reserveiviagens-tech/rsv360/pull/680) | Restore + migrate efêmero (`3ebf9d33`) |

Os cinco checks do #680 passaram: `backend-tests`, `backend-typecheck`, `frontend-typecheck`, `monorepo-build` e `turismo-eslint-gate`.

PRs abertos relevantes, preservados: #676 (documentação PG-5), #670 (npm audit), #669 (JWT opcional do portal), #668 (schema de reembolso), #667 (tenant no JWT), #666, #665, #664, #642 e PRs de dependências. A listagem inicial foi limitada aos 30 mais recentes.

## 2. Infraestrutura local

| Container | Imagem | Estado | Porta |
|-----------|--------|------|-------|
| `rsv360-postgres` | `pgvector/pgvector:pg16` | Up, healthy | `127.0.0.1:5433->5432` |
| `rsv360-redis` | `redis:7-alpine` | Up, healthy | `127.0.0.1:6379->6379` |
| `rsv360-backend` | `rsv360-backend` | Up, healthy | 3002 |
| `rsv360-frontend` | `ghcr.io/reserveiviagens/rsv360/frontend:staging` | Up, healthy | 8081 |
| `rsv360-site-publico` | `rsv360-site-publico` | Up, healthy | 3000 |
| `rsv360-admin` | `rsv360-admin` | Up, healthy | 3004 |
| `rsv360-turismo` | `rsv360-turismo` | Up, healthy | 3005 |
| `rsv360-guest` | `rsv360-guest` | Up, healthy | 3006 |
| `rsv360-grafana` | `grafana/grafana-oss:11.1.5` | Up, healthy | 3007 |
| `rsv360-prometheus` | `prom/prometheus:v2.54.1` | Up, healthy | 9090 |
| `rsv360-alertmanager` | `prom/alertmanager:v0.27.0` | Up, healthy | 9093 |

- Nenhum container efêmero de restore estava presente na listagem local.
- O PostgreSQL local usa o volume `rsv360_rsv360_pgdata`. Existem outros volumes nomeados e anônimos de frentes anteriores; nenhum foi removido.
- L operacional: `rsv360-postgres`, banco `rsv_360_ecosystem`. S operacional: `rsv360-staging-postgres`, banco `rsv360_staging_db`, sem porta publicada no host.
- Flags: os nomes `MULTI_PROPERTY_USE_DB` e variáveis de RLS não apareceram no ambiente dos containers backend local e de staging. Isso não comprova o comportamento efetivo da aplicação, que pode ler outras fontes de configuração. Nenhum `.env` foi lido.
- Journal em `main`: 72 entradas, última `0072_rls_phase2_prep`.

## 3. Backups recalculados

| Ambiente | Arquivo | SHA-256 | Resultado |
|----------|---------|---------|-----------|
| L | `pg5-ops-L-full-2026-12-26T223411.dump` | `a6cd2ad418c17790ef0ad008982db1a014cd470680f6f06dee6dac0a74a22464` | MATCH |
| L | `pg5-ops-L-schema-only-2026-12-26T223411.sql` | `e1b67331fe3fd3e295c75f61c40ba812d0b82509197dd129b3ad0fdb2b9c3e2a` | MATCH |
| S | `pg5-ops-S-full-2026-12-27T013557Z.dump` | `c36919e1ef76f37d6c8ea10a6e0076601c3e4d0db5ad648546b3f45254848769` | MATCH |
| S | `pg5-ops-S-schema-only-2026-12-27T013557Z.sql` | `f56cb0e73568536e529819e922ad1b82abe6758bd3fe20a3c13b286e0fcaee2f` | MATCH |

Referência: [pg5-validation-backups-integrity.tsv](pg5-validation-backups-integrity.tsv). Os backups foram feitos antes das migrations 0070–0072.

## 4. Integridade das evidências #678–#680

Foram recalculados os 22 TSVs `pg5-validation-*.tsv` versionados. **Todos os 22 hashes do corpo atestado coincidem**, tanto no disco quanto nos blobs do Git.

Limitações de documentação encontradas, sem alteração dos arquivos originais:

| Arquivo | Observação |
|---------|------------|
| `pg5-validation-restore-ephemeral-L.tsv` | Linhas 6–9 têm 5 colunas, em vez de 6 |
| `pg5-validation-restore-ephemeral-S.tsv` | Linhas 6–8 têm 5 colunas, em vez de 6 |
| `pg5-validation-restore-status-ephemeral.tsv` | Linhas 9–10 têm 5 colunas, em vez de 6 |
| `pg5-validation-drill-restore-migrate-S.tsv` | O primeiro drill de S registrou hashes; a estrutura de S foi verificada no suplemento `pg5-validation-drill-postcheck-S.tsv` |
| `pg5-validation-drill-restore-migrate-L.tsv` | O TSV resume as tabelas PG-5; FK, RLS e legado de L constam do log do drill |

Essas limitações não invalidam os hashes, mas devem ser consideradas pelo Owner na decisão formal.

## 5. Migrations e finais de linha

Os hashes registrados nos bancos correspondem aos arquivos com **CRLF**, usados na workstation Windows. Os blobs SQL em `main` usam **LF**. O conteúdo é idêntico após normalizar CRLF para LF.

| Arquivo | SHA-256 do blob Git (LF) | SHA-256 aplicado (CRLF) |
|---------|--------------------------|-------------------------|
| `0069_crm_rental_sign_cpf_masked.sql` | `a2ced1c7ba95ab449be2f2789bb8fdaa19a74cb49e05da6d4f2d73a80ef39012` | `54df9a2cae8f3e2bf377eb74da2d7c2cf9cfa75db5d04745a7405f1b416f41dc` |
| `0070_tenancy_membership.sql` | `2291aabc1ee683cbfb2e3c7c4163c571dcf85191c0c799a0aae3f952d7d3855f` | `282740ab7289efdd7086961e9195d36ccd9ac2accbfb4899c8fd9bbe30da6f54` |
| `0071_customer_tenant_relationships.sql` | `07dbdbd59ee8748f6eeed764e4320c3ebe791b80c49391dbe26a17e872a8c391` | `cfcd9bdb8eeafd718c1edd2611a5ce1fba77304064bdab206f7ff22b04ef50eb` |
| `0072_rls_phase2_prep.sql` | `237aa6695b236a3f333c660cbcb54a55b2d579f63f8cc347bae085cee69cb902` | `69cb42c86d3ddaaf42b81a7d8448b9e574fe52d80696aa2f555a8c4d7458435a` |

`backend/drizzle/meta/_journal.json`: `78b741517bcb500e064f2405612e1d7da06853d67bbde9aea0fb3fd1d745a8be`.

Consequência para a reconciliação do VPS: uma futura verificação por hash deve distinguir diferença de conteúdo de diferença de final de linha. Não alterar `__drizzle_migrations`.

## 6. Governança

Gate 4 aguarda decisão formal do Owner. Fase 5, flags, RLS 2b operacional, restart, smoke de escrita e produção continuam bloqueados.
