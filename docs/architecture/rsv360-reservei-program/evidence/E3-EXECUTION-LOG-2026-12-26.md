# E3 — Log de execução equalização (parcial)

**Autorização Owner:** 26/12/2026 (`autorizar execução equalização E3` na sequência “todos em ordem”).

## Concluído

| Step | Ação | Evidência |
|------|------|-----------|
| E3.1 (L) | Backup **schema-only** local | `backups/local-schema-only-2026-12-26.sql` |
| Pré-flight | Drizzle reconcile **read-only** staging | `e3-drizzle-reconcile-staging-readonly-2026-12-26.tsv` |
| PG1C-003 | Inventário delta pós-autorização | `PG1C-003-REPORT-2026-12-26.md` |

## Rodada 26/12 (Owner — completar E3)

| Step | Resultado |
|------|-----------|
| E3.1 (S) | `backups/staging-schema-only-2026-12-26.sql` |
| Sync journal | `backend/drizzle/` → VPS + `docker cp` → container `backend` |
| E3.2 migrate (S) | **OK** — `npm run migrate` no container; `drizzle.__drizzle_migrations` **62 → 69** |
| Mecanismo | Drizzle aplica entradas com `when` > último `created_at` (tip **100** = `1788570000000`) → **0062–0069** |

## Pendente

| Step | Motivo |
|------|--------|
| E3.2 (L) | Local docker 67→69 quando Owner quiser |
| E3.3 delta 14+3 tabelas (adjunct / `enterprise_users` órfão) | PG3-P04 + E1; **não** resolvido só com Drizzle |
| E3.4 cópia dados L→S | LGPD |
| PG3-P03 | Re-inventário read-only recomendado |

## Recomendação imediata (próximo gate E3)

1. Rodar reconcile read-only **local** (journal HEAD + `drizzle.__drizzle_migrations` via docker).  
2. Documentar baseline repair ou migration “stamp” **apenas** com plano de rollback.  
3. Aplicar primeiro em **S** (menos dados) após backup S.  
4. Só então re-inventário PG3-P03.

## Staging mutável

Nenhum `migrate`, `psql` DDL/DML ou `docker compose` restart além de `SELECT`/reconcile read-only nesta rodada.