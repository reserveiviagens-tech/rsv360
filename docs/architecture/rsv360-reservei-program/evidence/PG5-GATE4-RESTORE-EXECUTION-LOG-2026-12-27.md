# PG5 Gate 4 — Restore efêmero (execução)

**Data:** 2026-12-27 (UTC)  
**Autorização Owner:** execução integral da trilha restore efêmero (sem tocar bancos operacionais).  
**Ref `main`:** `33f1a744` (#678 merged).

## Escopo

| Item | Ação |
|------|------|
| DB operacional L (`rsv_360_ecosystem` @ `127.0.0.1:5433`) | **Não conectado** para restore |
| DB operacional S (`rsv360_staging_db` compose) | **Não usado** |
| Containers efêmeros | `pg5-restore-ephemeral-l`, `l2`, `s3` — **removidos** ao final |

## Pré-condição dos dumps (log PG5-OPS Fase 0)

Backups tomados **antes** de migrate 0070–72. Restore validado como **ponto no tempo Fase 0**, não como cópia do estado pós-ops dos TSVs #678.

## Fase A — `pg_restore --list`

| Ambiente | Resultado |
|----------|-----------|
| L | TOC ~1176; 1187 linhas; CUSTOM gzip; dbname `rsv_360_ecosystem` |
| S | TOC ~1109; 1165 linhas; dbname `rsv360_staging_db`; via `docker run postgres:16` no VPS |

## Fase B — Restore L (workstation)

1. **Tentativa 1** (`postgres:16`, sem `vector`): `pg_restore` exit **1**, 15 erros (tabelas `agente_conhecimento` / índices HNSW).
2. **Tentativa 2** (`pgvector/pgvector:pg16`, porta **5545**, DB `pg5_restore_ephemeral_l2`):
   - `CREATE EXTENSION vector`
   - `pg_restore --no-owner --no-acl` exit **0**
   - `drizzle.__drizzle_migrations`: **67** linhas
   - Tabelas `public`: **135**
   - `enterprise_users`: **presente** (legado pré-0070)
   - `property_users` / `customer_tenant_relationships`: **ausentes** (esperado no backup Fase 0)
   - Hashes 0070–72 em tracking: **ausentes** (esperado)

## Fase C — Restore S (VPS)

1. Container dedicado `pg5-restore-ephemeral-s3`, volume dump `:ro`, imagem `pgvector/pgvector:pg16`.
2. `CREATE EXTENSION vector` + `pg_restore` exit **0** (log `/tmp/pg5-s3-restore.log`, 0 linhas `error:`).
3. Pós-restore: drizzle **69**, tabelas public **130**, PG-5 tables **ausentes** (coerente com pré-ops S documentado).
4. Container **removido**.

## Não executado

- Restore nos bancos de staging/produção em uso.
- Migrate pós-restore no efêmero (caminho de recuperação futuro: restore + `migrate` + validação).
- Reconciliação checkout VPS (plano separado).

## Governança

Sem flags, restart da stack, smoke de escrita, RLS 2b, produção, ou merge automático.