# PG5 Gate 4 — Revisão independente (documental)

**Data:** 2026-12-27  
**Repositório:** `reserveiviagens-tech/rsv360`  
**Auditor:** agente Cursor (tarefa Owner)  
**Modo:** READ-ONLY — **nenhuma** conexão de escrita a banco, migrate, DDL, deploy ou alteração de ambiente.

## 1. Objetivo

Determinar, com base **apenas** em artefatos locais e Git, se a evidência pós PG5-OPS L/S (0070→0072) demonstra os critérios documentais do **Gate 4**.

## 2. Escopo e limitações

- Não executou `migrate`, `preflight` operacional, restore, SSH de escrita, nem queries SQL em L/S.
- Não atestou integridade binária dos dumps S (somente paths no log).
- Não atestou existência da tabela renomeada `enterprise_users_pg3_p04_orphan_20261226` no catálogo (ausente nos TSVs).
- Políticas RLS: TSVs não exportam `qual` / `with_check` completos — ver seção 11.

## 3. Estado Git inicial (preservado)

| Campo | Valor |
|-------|--------|
| Diretório | `c:\Users\RSV 360\Documents\rsv360-pg5-tracking` |
| Branch | `main` |
| HEAD | `b0f2b1f4f2eb8be853877a0f42d4d9bf659a4942` (= `origin/main`) |
| WIP | 9× TSV `pg5-validation-*` modificados vs #677; logs/planos untracked; `.pr-body-*` untracked |
| Ação | Nenhum reset/stash/pull; artefatos originais não reescritos pela auditoria |

## 4. Inventário de artefatos

| Nome | Caminho | Existe | Bytes | `mtime` (UTC) | SHA-256 arquivo integral | SHA-256 corpo atestado | Resultado |
|------|---------|--------|-------|---------------|--------------------------|------------------------|-----------|
| `pg5-validation-L.tsv` | `evidence/` | Sim | 3789 | 2026-12-27T01:41:17Z | `2e71d95952acf80f0a4bf0dea7248969de4ebdff779d1ba1178b024ee0ffddad` | `9e933542ecc9263862e3c5842c224fdd233a869d555f2c1bb5c019f28f32c1db` | **MATCH** |
| `pg5-validation-S.tsv` | `evidence/` | Sim | 4033 | 2026-12-27T01:42:08Z | `b2999062813f9a932afbbaa845814683e7683a8f8d16a99ddfb2f06de024e219` | `5bbca2eaa7bebcbf268b4f65b92a74a67a795345667219d116fb9314b2666272` | **MATCH** |
| `pg5-validation-migrations-L.tsv` | `evidence/` | Sim | 10459 | 2026-12-27T01:42:08Z | `09b43cad541b408aa4548b3395cfa50442c83a67e14c8878cbace0c1a92275f5` | `7df8aedc237cf5b25749084869a46cd84c8a2dceaadee6ca450d2581e00dbb61` | **MATCH** |
| `pg5-validation-migrations-S.tsv` | `evidence/` | Sim | 10683 | 2026-12-27T01:42:14Z | `a7b4114a1528c5717c7b7a29626b45107d41bdad761434148282a268e0ad7d12` | `177763a91a38f043f90d160344f17da23ef26362770393491b0e79206b91ff26` | **MATCH** |
| `pg5-validation-properties-constraints-L.tsv` | `evidence/` | Sim | 949 | 2026-12-27T01:42:09Z | `faa2d299994602a104b1a885fd69f80f49d012f49191e0207ea9a997a6a50eee` | `d1f78988efa7c495ab3b137562e49ed2f20b05e9103929f6d1c35aa4ee54b4a4` | **MATCH** |
| `pg5-validation-properties-constraints-S.tsv` | `evidence/` | Sim | 949 | 2026-12-27T01:42:20Z | `664bac818230ea703efe4eec1359008e5c2e1570bcbf77cf7317196f4bc0e7f6` | `7d3fd1f6fcf22a4a0a07031df2ef2171700de3d3addb6e3d2475050fe98aec33` | **MATCH** |
| `pg5-validation-rls-policies-L.tsv` | `evidence/` | Sim | 1619 | 2026-12-27T01:42:12Z | `8f8979564b2dc201929a2a15c4f4ac957a6024ecc4828a93e7ccf08d0ce3ce89` | `8c16b3ab2ec996562f129a6a97282dcc8e492470b8d4d4dac88865f3c64493c4` | **MATCH** |
| `pg5-validation-rls-policies-S.tsv` | `evidence/` | Sim | 1619 | 2026-12-27T01:42:36Z | `19034b5550aadd17ad9dff06ee59997f4655843a905dace1bc436e99e402ef88` | `d0430bcbeaac625c41f933180c1f5c0c478a065aa27c32727cf5a53674915ae3` | **MATCH** |
| `pg5-validation-migrations-diff.tsv` | `evidence/` | Sim | 28495 | 2026-12-27T01:42:36Z | `e6a5b00acc6c19d39ae60131cf517c596ecc7a1c40fc54ab1cbc952cc8aa04bd` | `fd3748ed822c79dbc76907e824073c2e30cc5c8ffeeb4ca35b13d1876c0e3b2e` | **MATCH** |
| `PG5-OPS-EXECUTION-LOG-2026-12-27.md` | `evidence/` | Sim | — | — | (markdown) | n/a | Lido |
| Cópia `Downloads/pg5-validation-L.tsv` | Downloads | Sim | 3789 | idêntico ao repo | mesmo full hash | mesmo atestado | **MATCH** |

Algoritmo de atestação: bytes UTF-8 **antes** da linha `{L|S|DIFF}\tRUN\t\ttsv_sha256\t`, sem normalizar EOL.

## 5. Revisão do log operacional

| Item | Evidência no log | Suporte independente | Classificação |
|------|------------------|----------------------|---------------|
| Backup L full + schema | Paths + timestamp ops | Arquivos locais existem (`2.65 MB` full, `284 KB` schema); **sem** SHA-256 do dump nem restore | **PARCIAL** |
| Backup S | Path VPS | **NOT_AVAILABLE** localmente; sem hash/restore | **INCONCLUSIVO** |
| PG3-P04 RENAME | SQL + motivo hook | TSV: novo `enterprise_users` com `has_revoked_at=true`, `orphan_decided_by=false`; **não** lista tabela renomeada | **PARCIAL** |
| Migrate L 0069→72 | OK | Tags RECORDED + hashes SQL em tracking L | **CONFIRMADO** (documental) |
| Migrate S 70→72 | OK + docker cp | Tags RECORDED + hashes SQL em tracking S | **PARCIAL** (proveniência VPS) |
| Produção | Ausente | n/a | **NÃO APLICADO** |

## 6. Proveniência staging

Ver `PG5-OPS-PROVENANCE-MANIFEST-2026-12-27.md`. Resumo:

- Bytes das migrations em `b0f2b1f4`: **CONFIRMADO** (SHA-256).
- Hashes em L/S `__drizzle_migrations` para 0070–72: **coincidem** com arquivos versionados (`hash_match=true` no diff).
- Checkout VPS `94c2ba7` vs `main`: **DIVERGENTE** (pendência operacional; não invalida hash do SQL aplicado relatado).

## 7. Revisão migrations (Git `b0f2b1f4` = `main` atual)

| Migration | Conteúdo esperado | Revisão estática |
|-----------|-------------------|------------------|
| **0070** | `enterprise_users`, `property_users`, FK `properties_enterprise_id_fkey`, guard PG3-P04 | Presente; bloqueio `decided_by` sem `revoked_at` |
| **0071** | `customer_tenant_relationships`, FKs, UNIQUE, trigger coerência `enterprise_id`↔`property` | Presente (`sync_customer_tenant_relationship_enterprise`) |
| **0072** | RLS ON; policies `rls_phase2a_*` `FOR ALL USING (true) WITH CHECK (true)` | Presente; **sem** `rsv360.rls_enforce` |

`main` @ HEAD **é** `b0f2b1f4`; não há divergência adicional migrations vs `main` neste commit.

## 8. Tracking Drizzle (TSV migrations)

| Métrica | L | S |
|--------|---|---|
| `DRIZZLE_COUNT` | 71 | 72 |
| `max_created_at` | 1788580000000 (0072) | 1788580000000 (0072) |
| Tags 0070–72 `recorded_*` (diff) | true | true |
| Serial `id` para mesma tag | 71–73 | 108–110 | **TRACKING_DIVERGENCE** esperada (serial por ambiente) |
| `hash_match` 0070–72 | true | true | **MIGRATION_CONTENT_MATCH** |

## 9. Properties constraints

| Critério | L | S |
|----------|---|---|
| `MIGRATION_0070_CROSS` | `PRESENT_EXACT_0070` | `PRESENT_EXACT_0070` |
| Definição FK | `ON DELETE RESTRICT` | Idem |
| `enterprise_id` NOT NULL (note) | NO | NO |

## 10. RLS 2a

| Critério | L | S |
|----------|---|---|
| `relrowsecurity` nas 3 tabelas PG-5 | true | true |
| Policy names `rls_phase2a_*` | 3 policies | 3 policies |
| `permissive` / `cmd` / `qual` / `with_check` no TSV | **Apenas** `PERMISSIVE` no campo value | **INCONCLUSIVO** |
| Evidência migration 0072 | `USING (true) WITH CHECK (true)` | **MIGRATION_CONTENT_MATCH** (não runtime) |

**Proposta futura (não executada):** coleta read-only `pg_policies` com `qual`/`with_check` explícitos.

## 11. TSV primários — conferência de expectativas

| Critério | L (TSV) | S (TSV) |
|----------|---------|---------|
| Tags 0070–72 RECORDED | Sim | Sim |
| Três tabelas PG-5 PRESENT | Sim | Sim |
| `orphan_decided_by` / `has_revoked_at` | false / true | false / true |
| FK `properties_enterprise_id_fkey` na seção FK | Sim | Sim |
| RLS on + policy row | Sim | Sim |
| `DRIZZLE_COUNT` | 71 | 72 |

## 12. Matriz Gate 4

| Critério | L | S | Evidência | Classificação | Pendência |
|----------|---|---|-----------|---------------|-----------|
| Integridade TSV (hash atestado) | OK | OK | §4 | **CONFIRMADO** | — |
| Tracking 0070–72 | RECORDED | RECORDED | primário + diff | **CONFIRMADO** | — |
| Hash tracking = SQL versionado | Match | Match | migrations TSV | **MIGRATION_CONTENT_MATCH** | — |
| Estruturas membership | PRESENT | PRESENT | primário | **CONFIRMADO** | — |
| Customer relationship | PRESENT | PRESENT | primário | **CONFIRMADO** | — |
| FK properties→enterprises | EXACT 0070 | EXACT 0070 | constraints TSV | **CONFIRMADO** | — |
| PG3-P04 legado | RENAME (log) | N/A | log + schema novo | **PARCIAL** | Prova catálogo tabela renomeada |
| RLS habilitado | true | true | primário + rls TSV | **CONFIRMADO** | — |
| Policies RLS 2a (runtime) | Nomeadas | Nomeadas | TSV incompleto | **INCONCLUSIVO** | Coleta `qual`/`with_check` |
| Histórico migrations global | 71 rows | 72 rows | diff | **TRACKING_DIVERGENCE** | Documentado; OK para PG-5 tags |
| Proveniência staging | N/A | docker cp | manifest | **PARCIAL** | Equalizar checkout VPS |
| Backup | Path local | Path remoto | log + arquivo L | **PARCIAL** / **INCONCLUSIVO** | SHA dump + restore |
| Restore testado | — | — | — | **INCONCLUSIVO** | Owner/ops |
| Execução ops (Fases 0–4) | Relato + TSV | Idem | log | **PARCIAL** | Gate 4 ≠ log sozinho |

## 13. Conclusão técnica

A evidência documental pós-ops é **internamente consistente**: hashes atestados dos TSVs **batem**, tags **0070–72 RECORDED** em L e S, estruturas PG-5 **PRESENT**, FK `properties_enterprise_id_fkey` **exata**, hashes Drizzle das três tags **iguais** aos SQL em `b0f2b1f4`, e RLS **habilitado** nas três tabelas com policies nomeadas fase 2a.

**Gate 4 documental: `PENDENTE`** — critérios obrigatórios **não** totalmente fechados:

1. Backup/restore **não** atestados.  
2. Conteúdo runtime das policies (**`USING`/`WITH CHECK`**) **INCONCLUSIVO** nos TSVs.  
3. Proveniência do **checkout VPS** **divergente** de `main` (pendência operacional separada).  
4. PG3-P04 **RENAME** não verificado no catálogo além do log.

**Não** classificado como `NÃO CONFIRMADO`: não há `HASH_MISMATCH` nem contradição material entre TSV e log nas tags PG-5.

## 14. Decisão pendente do Owner

- Fechar Gate 4 como **CONFIRMADO** aceitando pendências backup/RLS detalhe/proveniência VPS como risco documentado, **ou**
- Exigir coleta read-only complementar (policies + `to_regclass` órfão) e atestação de backups antes de Fase 5.

## 15. Bloqueios inalterados

Fase 5, `MULTI_PROPERTY_USE_DB`, restart, smoke de escrita, RLS 2b, produção, DROP do legado — **permanecem bloqueados**.

## 16. Declaração

Esta revisão **não executou** operações de banco nem alterou ambientes. Apenas leitura, hash e documentação local.