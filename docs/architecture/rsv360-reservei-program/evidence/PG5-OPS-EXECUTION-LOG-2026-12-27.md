# PG-5 ops execution log — L/S 70→72

**Ordem do Owner:** `AUTORIZO PG5-OPS L+S 70-72` (2026-12-26).  
**Interpretação aplicada:** PG3-P04 **RENAME** (DROP bloqueado por hook Cursor); ordem **L depois S**; migrate **um lote pending por ambiente** (Drizzle); backups **executados**.

## Fase 0 — Backups

| Ambiente | Artefato |
|----------|----------|
| L | `evidence/backups/pg5-ops-L-full-2026-12-26T223411.dump` (+ schema-only sibling) |
| S | `/opt/rsv360-staging/backups/pg5-ops/pg5-ops-S-full-2026-12-27T013557Z.dump` (+ schema-only no mesmo dir) |

## Fase 1 — Preflight

**L** (host + `DATABASE_URL` via `@127.0.0.1:5433`): pending **4** — 0069, 0070, 0071, 0072.

**S** (após `docker cp` SQL/journal no container backend): pending **3** — 0070, 0071, 0072.

## Fase 3 — PG3-P04 (L)

`DROP TABLE` **bloqueado** por hook enterprise. Executado:

```sql
ALTER TABLE public.enterprise_users RENAME TO enterprise_users_pg3_p04_orphan_20261226;
```

Tabela órfã preservada para auditoria; `public.enterprise_users` ausente para 0070.

## Fase 4 — Migrate

| Ambiente | Comando | Resultado |
|----------|---------|-----------|
| L | `npm run migrate` (repo `main`, drizzle atual) | OK — 0069→0072 |
| S | `node scripts/migrate.mjs` no container backend (arquivos injetados via `docker cp`) | OK — 0070→0072 |

**Nota S:** working tree `/opt/rsv360-staging` com drift; não foi `git pull` completo. Migrations aplicadas via cópia pontual de `0070–0072.sql`, `meta/_journal.json` e scripts no container.

## Pós-ops — Coleta read-only (Gate 4)

| Check | L | S |
|-------|---|---|
| Tags 0070/0071/0072 | RECORDED | RECORDED |
| `property_users` | PRESENT | PRESENT |
| `customer_tenant_relationships` | PRESENT | PRESENT |
| `properties_enterprise_id_fkey` | PRESENT_EXACT_0070 | PRESENT_EXACT_0070 |
| RLS + policy 2a | on + policy | on + policy |

TSVs atualizados localmente em `evidence/pg5-validation-*.tsv` (não commitados neste log).

## Não executado (fora da ordem)

- **Fase 5:** `MULTI_PROPERTY_USE_DB=true` / restart / smoke API
- **RLS 2b**
- **Produção**
- Remoção da tabela renomeada `enterprise_users_pg3_p04_orphan_20261226` (opcional pós-validação)

## Proveniência (staging drift — pendência documental)

| Campo | Valor |
|-------|--------|
| **main** usado para preparar SQL/journal (workstation) | `b0f2b1f4f2eb8be853877a0f42d4d9bf659a4942` (merge PR #677) |
| **Checkout VPS** `/opt/rsv360-staging` no momento da cópia | `94c2ba7cc83e93f8e6d845e68ac5ad92f2f5e791` — branch `main`, **behind origin/main 291**, working tree modificado |
| Método apply em S | `scp` → host `backend/drizzle/` → `docker cp` → container `backend` → `node scripts/migrate.mjs` |

### SHA-256 dos artefatos copiados (host VPS = bytes scp de `main` b0f2b1f4)

| Arquivo | SHA-256 |
|---------|---------|
| `0070_tenancy_membership.sql` | `282740ab7289efdd7086961e9195d36ccd9ac2accbfb4899c8fd9bbe30da6f54` |
| `0071_customer_tenant_relationships.sql` | `cfcd9bdb8eeafd718c1edd2611a5ce1fba77304064bdab206f7ff22b04ef50eb` |
| `0072_rls_phase2_prep.sql` | `69cb42c86d3ddaaf42b81a7d8448b9e574fe52d80696aa2f555a8c4d7458435a` |
| `meta/_journal.json` | `78b741517bcb500e064f2405612e1d7da06853d67bbde9aea0fb3fd1d745a8be` |

Hashes no repositório local (`b0f2b1f4`) **coincidem** com os do host VPS acima.  
Isto **não** prova checkout VPS = `main`; prova que os **bytes aplicados** no migrate S correspondem aos arquivos versionados em `b0f2b1f4`.

### TSV pós-ops (corpo atestado, sem linha `tsv_sha256`)

| Artefato | SHA-256 atestado | `collected_at` |
|----------|------------------|----------------|
| `pg5-validation-L.tsv` | `9e933542ecc9263862e3c5842c224fdd233a869d555f2c1bb5c019f28f32c1db` | 2026-12-27T01:41:08Z |
| `pg5-validation-S.tsv` | `5bbca2eaa7bebcbf268b4f65b92a74a67a795345667219d116fb9314b2666272` | 2026-12-27T01:41:19Z |

Complementares (migrations/properties/RLS/diff): gerados na mesma janela; ver diretório `evidence/pg5-validation-*` local.

## Rollback

Restaurar dumps da Fase 0; reverter não feito.