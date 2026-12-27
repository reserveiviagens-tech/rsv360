# PG5 Gate 4 — Revisão independente v2 (pós coleta complementar)

**Data:** 2026-12-27  
**Repositório:** `reserveiviagens-tech/rsv360`  
**PR só-evidência:** [#678](https://github.com/reserveiviagens-tech/rsv360/pull/678) (sem merge)  
**Commit inicial PR:** `299d66a1`  
**Modo:** READ-ONLY — consultas `BEGIN TRANSACTION READ ONLY` + `SHOW transaction_read_only=on`; sem DDL/DML, migrate, restore operacional, deploy ou restart.

## 1. Objetivo desta versão

Complementar a revisão v1 (`PG5-GATE4-INDEPENDENT-REVIEW-2026-12-27.md`, **não alterada**) com:

1. Conteúdo runtime das policies RLS 2a (`qual` / `with_check`) em L e S.  
2. Confirmação catálogo da tabela legado PG3-P04 renomeada em L.  
3. SHA-256 independente dos backups (L local; S via SSH read-only).  
4. `pg_restore --list` no dump L (sem restore).  
5. Status documental de restore.  
6. Matriz Gate 4 atualizada.

## 2. Artefatos complementares (novos)

| Arquivo | `tsv_sha256` (corpo atestado) |
|---------|-------------------------------|
| `pg5-validation-rls-policies-postcheck-L.tsv` | `6b1b431f7d057e45fc0c4ea78c0c8eb40ac63a247dc7211776837bf3dcf8990b` |
| `pg5-validation-rls-policies-postcheck-S.tsv` | `044fc25025f8e605149cfc918531aa493e3198a632dc8b17fb3cd17523e7a33a` |
| `pg5-validation-pg3-p04-legacy-L.tsv` | `e44133924ad2b003521d27f5f48f53615aca8a5ebe90d563b08fa17ffec5fff2` |
| `pg5-validation-backups-integrity.tsv` | `64741cb6cdc4b3c5028ff945a829e9277a6b10d1d24933607df56d839b740c8e` |
| `pg5-validation-restore-status.tsv` | `a6c8613e259979fa6ad8aee2a3fa3c1a20bad6253a3b8ec0f9ca5c6a7928f0cd` |

Coleta RLS: `pg_policies` + `pg_class` via psql read-only (L: Docker `rsv360-postgres`; S: SSH → compose `postgres`).  
Gate read-only confirmado (`transaction_read_only=on`) antes das consultas.

## 3. Policies RLS 2a (runtime vs `0072_rls_phase2_prep.sql`)

| Tabela | L | S |
|--------|---|---|
| `relrowsecurity` | true | true |
| `relforcerowsecurity` | false | false |
| Policy `rls_phase2a_*` | 3 nomes esperados | Idem |
| `permissive` | PERMISSIVE | PERMISSIVE |
| `cmd` | ALL | ALL |
| `roles` | `{public}` | `{public}` |
| `qual` | `true` | `true` |
| `with_check` | `true` | `true` |

**Comparação migration:** expressões equivalentes a `FOR ALL USING (true) WITH CHECK (true)`.  
**RLS 2b / `rsv360.rls_enforce`:** não observado (nenhuma policy restritiva adicional).  
**Classificação:** **CONFIRMADO** em L e S.

## 4. Legado PG3-P04 (L)

| Verificação | Resultado |
|-------------|-----------|
| `to_regclass('public.enterprise_users_pg3_p04_orphan_20261226')` | Tabela presente |
| `row_count` | **0** |
| Colunas | 8 (incl. `decided_by` legado) |
| Constraints catálogo | 7 (checks, PK, UNIQUE, FKs internos) |
| S | **NOT_APPLICABLE** (RENAME documentado apenas em L) |

**Classificação L:** **CONFIRMADO** (preservação pós-RENAME; sem DROP).

## 5. Backups — integridade

| Artefato | Ambiente | SHA-256 | Tamanho | Lista `pg_restore` |
|----------|----------|---------|---------|-------------------|
| `evidence/backups/pg5-ops-L-full-2026-12-26T223411.dump` | L | `a6cd2ad418c17790ef0ad008982db1a014cd470680f6f06dee6dac0a74a22464` | 2 654 651 B | **OK_LIST_READABLE** (~1176 TOC) |
| `evidence/backups/pg5-ops-L-schema-only-2026-12-26T223411.sql` | L | `e1b67331fe3fd3e295c75f61c40ba812d0b82509197dd129b3ad0fdb2b9c3e2a` | 284 076 B | n/a (SQL texto) |
| `/opt/rsv360-staging/backups/pg5-ops/pg5-ops-S-full-2026-12-27T013557Z.dump` | S | `c36919e1ef76f37d6c8ea10a6e0076601c3e4d0db5ad648546b3f45254848769` | 2 492 679 B | **NOT_VERIFIED_THIS_TASK** |
| `/opt/rsv360-staging/backups/pg5-ops/pg5-ops-S-schema-only-2026-12-27T013557Z.sql` | S | `f56cb0e73568536e529819e922ad1b82abe6758bd3fe20a3c13b286e0fcaee2f` | 276 688 B | n/a |

Log PG5-OPS **não** continha SHA prévio → primeira atestação independente; sem divergência reportada.

**Classificação:** L **PARCIAL** (hash + list OK; restore não feito). S **PARCIAL** (hash remoto OK; list dump não verificado nesta tarefa).

## 6. Restore

| Item | Valor |
|------|--------|
| Evidência restore em banco efêmero | **Ausente** |
| Registro TSV | `RESTORE_TEST_NOT_PERFORMED` |
| Política | `BACKUP_NOT_FULLY_VALIDATED` |

**Classificação:** **INCONCLUSIVO** (critério Gate 4 de restore testado não fechado).

## 7. Proveniência staging (inalterada na essência)

| Dimensão | Estado |
|----------|--------|
| Bytes migrations em `b0f2b1f4` | **CONFIRMADO** (manifest) |
| Tracking 0070–72 hash_match | **CONFIRMADO** (TSVs primários) |
| Checkout VPS `94c2ba7` vs `main` | **DIVERGENTE** (~291 commits; working tree sujo; `docker cp` SQL) |
| Cópia container→host S | **PARCIAL** (sem re-hash byte-a-byte do arquivo dentro do container) |

## 8. Matriz Gate 4 (atualizada)

| Critério | L | S | Evidência | Classificação |
|---|---|---|---|---|
| Hash TSV primário | OK | OK | v1 §4 | **CONFIRMADO** |
| Tags 0070–72 | RECORDED | RECORDED | primário | **CONFIRMADO** |
| Membership tables | PRESENT | PRESENT | primário | **CONFIRMADO** |
| Customer relationship | PRESENT | PRESENT | primário | **CONFIRMADO** |
| FK properties | EXACT 0070 | EXACT 0070 | constraints TSV | **CONFIRMADO** |
| PG3-P04 legado | orphan 0 rows | N/A | `pg5-validation-pg3-p04-legacy-L.tsv` | **CONFIRMADO** / **NÃO APLICADO** |
| RLS habilitado | true | true | postcheck TSV | **CONFIRMADO** |
| Policies RLS 2a | MATCH 0072 | MATCH 0072 | postcheck TSV + psql | **CONFIRMADO** |
| Tracking migrations | 71 rows | 72 rows | diff | **CONFIRMADO** (divergência serial esperada) |
| Backup SHA-256 | OK + list | OK | backups-integrity TSV | **PARCIAL** |
| Restore testado | — | — | restore-status TSV | **INCONCLUSIVO** |
| Proveniência staging | N/A | docker cp drift | manifest + log | **PARCIAL** |

## 9. Conclusão geral

A coleta complementar **fecha** os lacunas de RLS (`qual`/`with_check`) e **confirma** o legado PG3-P04 renomeado em L com zero linhas. Backups ganham **primeira** atestação SHA-256 (L com TOC legível; S remoto sem `pg_restore --list` nesta tarefa).

**Gate 4 documental: permanece `PENDENTE`** até decisão do Owner, pois critérios obrigatórios ainda abertos:

1. **Restore testado** em banco efêmero (`RESTORE_TEST_NOT_PERFORMED`).  
2. **Validação integral backup S** (opcionalmente `pg_restore --list` no VPS).  
3. **Proveniência operacional VPS** ainda divergente de `main` (risco operacional separado da integridade do SQL aplicado).

Não há `HASH_MISMATCH` nos TSVs primários nem divergência material entre tracking e SQL versionado para 0070–72.

## 10. Bloqueios inalterados

Fase 5, `MULTI_PROPERTY_USE_DB`, restart, smoke de escrita, RLS 2b, `rsv360.rls_enforce`, produção, DROP do legado — **bloqueados**.

## 11. Declaração

Coleta read-only em L/S; hashes locais/remotos; `pg_restore --list` apenas em L. Nenhuma migration, DDL/DML, flag, restart ou restore operacional executados nesta tarefa.