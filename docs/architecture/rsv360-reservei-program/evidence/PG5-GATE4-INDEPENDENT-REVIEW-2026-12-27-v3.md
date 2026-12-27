# PG5 Gate 4 — Revisão independente v3 (restore efêmero)

**Data:** 2026-12-27  
**Base:** `main` @ `33f1a744`  
**v1 / v2:** inalterados.

## 1. Escopo

Execução da trilha restore **somente** em PostgreSQL efêmero (L workstation, S VPS). Bancos operacionais **não** restaurados.

## 2. Resultados

| Teste | L | S |
|-------|---|---|
| `pg_restore --list` | OK (1187 linhas) | OK (1165 linhas) |
| Restore efêmero exit 0 | Sim (`pgvector`, ext `vector`) | Sim (`s3`) |
| Pré-requisito `vector` | Obrigatório | Obrigatório |
| Drizzle rows pós-restore | 67 | 69 |
| PG-5 tables no dump restaurado | Só `enterprise_users` legado | Ausentes |
| Coerência com backup Fase 0 | **CONFIRMADO** | **CONFIRMADO** |

Os dumps PG5-OPS são **anteriores** ao migrate 0070–72. Restore comprova **recuperabilidade do ponto de backup**; estado pós-ops dos TSV #678 exige **restore + migrate** (não executado nesta trilha).

## 3. Matriz Gate 4 (atualizada)

| Critério | L | S | Classificação |
|---|---|---|---|
| Hash TSV primário | OK | OK | CONFIRMADO |
| RLS 2a / PG3 legado (runtime) | — | — | CONFIRMADO (v2) |
| `pg_restore --list` | OK | OK | CONFIRMADO |
| Restore efêmero | OK | OK | CONFIRMADO |
| PG-5 no backup restaurado | Parcial L | N/A | **NÃO APLICADO** (pré-migrate) |
| Restore → estado pós-ops | — | — | **PENDENTE** (migrate pós-restore) |
| Proveniência VPS | — | drift | **PARCIAL** |
| **Gate 4 global** | | | **PARCIAL** |

## 4. Conclusão

**Gate 4:** de *PENDENTE (restore)* para **PARCIAL** — capacidade de listar e restaurar dumps demonstrada; pendem reconciliação VPS e (se critério Owner) drill *restore + migrate* até equivalência com pós-ops.

**Fase 5:** **bloqueada.**

## 5. Artefatos desta trilha

- `PG5-GATE4-RESTORE-EXECUTION-LOG-2026-12-27.md`
- `pg5-validation-backups-pgrestore-list-S.tsv`
- `pg5-validation-restore-ephemeral-L.tsv` / `-S.tsv`
- `pg5-validation-restore-status-ephemeral.tsv`
- `PG5-VPS-CHECKOUT-RECONCILIATION-PLAN.md` (proposta)