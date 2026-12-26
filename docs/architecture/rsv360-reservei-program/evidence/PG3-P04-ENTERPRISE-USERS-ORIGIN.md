# PG3-P04 — Origem de `enterprise_users` (Local)

**Data:** 26/12/2026  
**Método:** read-only (grep repo, metadata Postgres, correlação adjunct SQL).

## Fatos

| Evidência | Resultado |
|-----------|-----------|
| Grep `enterprise_users` em `*.sql` / `*.ts` / `*.js` (excl. docs/backups) | **Zero** ocorrências produtivas |
| `server/modules/multi-property/db/property.repository.ts` | Runtime DDL para `property_users` + `properties` quando `MULTI_PROPERTY_USE_DB=true`; **sem** `enterprise_users` |
| Drizzle journal `0000–0069` | **Sem** tag `enterprise_users` |
| `backend/sql/*.sql` | `booking-*` adjuncts; **sem** enterprise |
| `database/migrations/` legado | `enterprises` / accommodations; **sem** `enterprise_users` |
| Tabela L | **0 rows**; DDL com roles `owner|admin|manager|viewer`, status `active|inactive|suspended|revoked`, FK `users` + `enterprises`, `decided_by` |
| `pg_stat_file` no relation file | mtime filesystem **2026-10-06** (indício de criação no volume docker, não prova de actor) |

## Correlação com outras tabelas “só L”

| Grupo | Origem provável no repo |
|-------|-------------------------|
| `booking_status_history`, `booking_side_effect_outbox` | `backend/sql/` (adjunct manual, fora do journal) |
| `crm_*` (4) | Drizzle `0066–0069` — **não aplicadas** em L/S uniformemente |
| `refund_*` | Drizzle `0062` — presente em L via drift / apply parcial |
| `enterprise_users` | **Sem arquivo correspondente** |

## Conclusão (fechamento PG3-P04)

**Classificação:** DDL **ad hoc / WIP tenancy** aplicada diretamente no Postgres local (psql, cliente GUI ou script não versionado), alinhada **conceitualmente** ao ADR-002 mas **fora** do pipeline Drizzle e do repositório.

**Não comprovado:** autor, commit, ticket ou sessão específica.

## Decisão recomendada (E1 / PG-5-tenancy-ddl)

1. **Não** replicar esta tabela em staging a partir do snapshot L.
2. Na fatia **PG-5-tenancy-ddl**, introduzir `enterprise_users` via **nova migration Drizzle** versionada (pode divergir do DDL órfão — migrar dados não há, 0 rows).
3. Em L lab: `DROP TABLE` órfã **somente** após migration versionada existir e gate Owner (fora desta fatia tracking).

## Risco

Código futuro pode assumir colunas do DDL órfão — comparar com migration nova antes do merge PG-5-tenancy-ddl.