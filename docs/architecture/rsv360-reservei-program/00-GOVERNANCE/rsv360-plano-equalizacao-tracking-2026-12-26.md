# RSV360 — Plano documental: equalização L×S + tracking de migrations

**Data:** 26/12/2026  
**Tipo:** Plano documental + **E3 parcialmente iniciado** — ver `../evidence/E3-EXECUTION-LOG-2026-12-26.md`  
**Resolve:** PG3-P01 (plano) + PG3-P02 (definição tracking)  
**Pré-requisitos atendidos:** PG-1C encerrado; ADR-001–004 ratificados documentalmente

---

## 1. Objetivo

Definir **como** equalizar schema Local (`rsv_360_ecosystem` @ 5433) e Staging (`rsv360_staging_db`) e **como** passar a registrar migrations aplicadas — **sem** rodar DDL/DML, sem SSH mutável, sem alterar repo salvo gate futuro.

---

## 2. Estado atual (evidência PG1C-002)

| Dimensão | Local | Staging |
|----------|-------|---------|
| Tabelas `public` | 135 | 124 |
| FKs | 97 | 80 |
| `__drizzle_migrations` | ausente | ausente |
| `enterprise_users` | existe, vazia, DDL com FK | ausente |
| `property_users` | ausente | ausente |
| Só em L (14) | ex. `crm_*`, `booking_status_history`, `enterprise_users` | — |
| Só em S (3) | — | `analytics`, `cotacao_leads`, `proposta_share_links` |
| Drizzle no repo | `backend/drizzle/` (69 journal) | não inferível pelo DB |

**Risco:** aplicar migrations “às cegas” sem inventário e tracking reproduz drift.

---

## 3. Princípios do plano

1. **Read-only first** em cada fase até Owner autorizar execução.  
2. **Uma fonte de verdade de DDL:** priorizar `backend/drizzle/` + adjunctos documentados (`backend/sql/`, `database/migrations/` legado) — decisão explícita em gate de execução.  
3. **Staging como alvo de convergência** com Local **ou** Local rebaixado a snapshot de lab — Owner escolhe em gate de execução (default recomendado: **convergir S→L_canônico** após definir canônico).  
4. **`enterprise_users` L:** investigar origem (PG3-P04) **antes** de replicar em S.  
5. **Nunca** equalizar em produção neste plano.

---

## 4. Fases (documentais)

### Fase E0 — Inventário delta (read-only)

| # | Atividade | Saída |
|---|-----------|--------|
| E0.1 | Diff tabelas/colunas L vs S (script SQL read-only) | Relatório PG1C-003 opcional |
| E0.2 | Mapear cada tabela “só L” / “só S” → arquivo repo | Matriz DDL↔repo |
| E0.3 | Listar hashes/journal Drizzle vs tabelas efetivas | Lacuna tracking |
| E0.4 | Documentar origem `enterprise_users` (logs deploy, dumps mascarados, histórico VPS read-only) | PG3-P04 |

**Autorização execução:** não requerida (read-only).

---

### Fase E1 — Definição do schema canônico (documental)

| # | Decisão Owner necessária |
|---|---------------------------|
| E1.1 | Modelo property: accommodation **001** vs multi-property `owner_id` — convergência explícita |
| E1.2 | Conjunto mínimo tenancy: `enterprises`, `properties`, `enterprise_users`, `property_users`, `customer_tenant_relationships` (futuro ADR-003) |
| E1.3 | Disposição tabelas “só L” CRM/refund (aplicar em S ou deprecar) |
| E1.4 | Disposição `cotacao_leads` / `analytics` (S) em L |

**Saída:** documento “schema canônico alvo” (personal store ou repo quando autorizado).

---

### Fase E2 — Tracking de migrations (design)

| Opção | Descrição | Recomendação |
|-------|-----------|--------------|
| **T1** | Adotar `__drizzle_migrations` via `backend/scripts/migrate.mjs` em todos os ambientes dev/staging | **Preferida** (já no repo) |
| T2 | Tabela audit custom + job que registra tag/hashing manual | Fallback legado |
| T3 | `schema_migrations` site-publico apenas | **Insuficiente** sozinha para monorepo |

**Regras T1 (propostas):**

- Primeiro apply em DB vazio ou após baseline dump documentado.  
- Baseline em DB **já populado:** migration “baseline” ou repair script **só** com gate e backup.  
- Proibir apply paralelo de SQL ad hoc sem entrada no journal.

---

### Fase E3 — Execução equalização (**BLOQUEADA** até ordem Owner)

| # | Atividade | Ambiente |
|---|-----------|----------|
| E3.1 | Backup / snapshot | L e S |
| E3.2 | Apply migrations idempotentes até journal alinhado | S primeiro (menos dados) ou L lab |
| E3.3 | Resolver 14+3 tabelas delta conforme E1 | Controlado |
| E3.4 | **Não** copiar dados L→S sem política LGPD | — |
| E3.5 | PG1C re-inventário (PG3-P03) | Read-only |

**Gatilho sugerido:** instrução explícita **“autorizar execução equalização E3”** — distinto de PG-5.

---

## 5. Critérios de sucesso (pós-E3, futuro)

- [ ] Mesma contagem de tabelas tenancy core em L e S (tolerância documentada para lab-only).  
- [ ] `__drizzle_migrations` presente e consistente com journal repo em L e S.  
- [ ] `property_users` / `enterprise_users` existem com DDL versionado no repo **ou** ADR de deprecação.  
- [ ] PG1C-003 confirma ausência de drift crítico 14/3.  
- [ ] PG3-P04 fechada ou aceita como exceção documentada.

---

## 6. O que este plano NÃO faz

- Não executa SQL mutável.  
- Não autoriza PG-5.  
- Não grava no Git.  
- Não altera staging VPS sem gate E3.

---

## 7. Próximo gatilho Owner (sugestões)

| Instrução | Efeito |
|-----------|--------|
| `executar PG1C-003 read-only` | Fase E0 |
| `autorizar execução equalização E3` | Somente equalização/tracking (ainda não código app) |
| `autorizar PG-5` | Ver `rsv360-pg5-gate-marco-2026-12-26.md` |

**Vinculado:** PG3-P01, PG3-P02 — status plano: **documentado**; execução: **aberta/bloqueada**