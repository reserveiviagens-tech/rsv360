# PG5 Gate 4 — Restore + migrate drill (efêmero)

**Autorização:** `AUTORIZO PG5-GATE4-RESTORE-MIGRATE-DRILL L+S EFÊMERO`  
**Ref Git (read-only):** `origin/main` @ `f65519a7`  
**Worktree:** sem `checkout main` / sem `pull` destrutivo; WIP preservado.

## Isolamento

| Alvo | Evitado |
|------|---------|
| L operacional `127.0.0.1:5433` / `rsv360-postgres` | Sim |
| S compose `postgres` / `rsv360_staging_db` | Sim |
| Efêmeros | `pg5-drill-l` :**5554**, `pg5-drill-s` (rede `pg5-drill-net`) — **removidos** |

## L

1. `pgvector/pgvector:pg16`, ext `vector`, restore dump Fase 0 exit **0**.
2. `RENAME enterprise_users` → `enterprise_users_pg3_p04_orphan_drill_20261227` (efêmero).
3. `DATABASE_URL` → `127.0.0.1:5554/pg5_drill_l_restored`; preflight pending **0069–0072**; `migrate` exit **0**.
4. Pós-drill: hashes 0070–72 = `main`; PG-5 tables PRESENT; FK `properties_enterprise_id_fkey`; RLS 2a `true`; legado 0 rows.

## S

1. Restore dump Fase 0 exit **0** (69 migrations baseline).
2. Artefatos `drizzle` + `migrate.mjs` em `/tmp/pg5-drill-backend` (não `git pull` VPS).
3. `node:20` em rede drill; `migrate` exit **0**.
4. Pós-drill: ids **108–110**, hashes 0070–72 = `main` (serial S esperado).

## Runbook

`CREATE EXTENSION vector` **antes** de `pg_restore` (confirmado L/S).

## Não executado

VPS reconciliation; flags; restart; smoke; operacional escrita; Fase 5.