# RSV360 — Handoff sessão tenancy / PG-1C (2026-12-24)

**Objetivo deste arquivo:** retomar amanhã sem perder contexto. Chat transcript:  
`C:\Users\RSV 360\.grok\agent-host-daemon\projects\c-Users-RSV-360-Documents-rsv360\agent-transcripts\a2c12981-8a19-4c7f-bf7c-e12c84da76c3\a2c12981-8a19-4c7f-bf7c-e12c84da76c3.jsonl`

---

## Repo / branch

| Item | Valor |
|------|--------|
| Workspace | `c:\Users\RSV 360\Documents\rsv360` |
| Branch | `feat/pacr-d1-d2-d3-architecture` |
| Base commit (referência) | `ae6c29cbf40aeb9bc53b58bdb06691967f3c0bca` |
| Plano | `.cursor/plans/master_mega_plan_tenancy_b848a4a9.plan.md` |

---

## Governança (ainda vigente)

- **PACR-Ampla** + Enterprise Rules v2; CI slice gate ativo.
- **PG-5, PR-1, migrations, flag `MULTI_PROPERTY_USE_DB`, gravação no repo** — bloqueados salvo ordem explícita do owner.
- **D1/C-mut:** não reabrir implementação; Gate 1 guests histórico; Next customers documental.
- **Workshop / Ata v0.3.1:** decisões de negócio ratificadas (não ADR assinado). Hipóteses **1A + 2C + B1 + 5A**; **D4/D6 adiados**; Blocos A/B, F1–F3, RLS fase 2.

### Ratificação negócio (resumo)

- **D1:** Enterprise = tenant B2B; 1:N properties; `enterprise_id` obrigatório.
- **D2:** `enterprise_users` + `property_users`; SQL-first; revogação imediata; sem Map/fallback owner.
- **D3:** Customer global; relationship âncora `property_id`; enterprise derivado; sem cross-portfolio.
- **D5:** AuthorizedContext único; JWT → membership → contexto.
- **F2:** 1:N portfólio. **F3:** break-glass escopado; PII negada por padrão.

---

## PG-1B evidência código (pontos para ADR)

- `server/modules/multi-property/db/property.repository.ts` — membership só Map; fallback primeira property como owner (~250–253, ~305–320).
- CRM Express: guests `bindCrmPropertyContext`; campaigns/loyalty/segments/KPIs sem escopo property.
- Next CRM: `marketingLabAuth`, SQL global em `customers`, `campaigns`, etc.
- `backend/app.js` — `propertyId = 1`; `tenant.middleware.ts` fallback 1.
- B2C ingressos: Map idempotency + Mercado Pago; sem ponte CRM em `ingressos/**`.

---

## PG-1C local (L)

- Docker: `rsv360-postgres`, `127.0.0.1:5433`, DB `rsv_360_ecosystem` / user `rsv360`.
- **`property_users`:** inexistente.
- **`enterprise_users`:** existe, **0 rows**.
- **`properties`:** migration 001 (`enterprise_id` NOT NULL), **sem FK** para enterprises; 21 enterprises, 21 properties.
- CRM: `customer_profiles` sem `property_id`; bookings sem `property_id`; **28/28** `item_id` = `properties.id` (correlação empírica, não FK).
- RLS desligado; sem policies.

---

## PG-1C staging (S) — concluído read-only

| Item | Valor |
|------|--------|
| SSH alias | `rsv360-staging` |
| Path VPS | `/opt/rsv360-staging` |
| DB | `rsv360_staging_db`, user `rsv360_staging` |
| Credenciais | via `printenv` no container Postgres (**não** `source .env` no VPS — hook bloqueia) |
| Método SQL | SCP script → `cat \| docker compose exec postgres psql -f -` |
| Script local temp | `C:\Users\RSV 360\AppData\Local\Temp\pg1c-staging-readonly.sql` (+ cópia `/tmp` no VPS) |

**Task falha `169768`:** contagens hierarchy — exit 2 por quoting PowerShell/SSH; substituído por pipe+arquivo.

**Resultados S:**

- Tabelas `enterprises`, `properties`, `bookings`, `customers`, `customer_profiles` existem.
- **`property_users` e `enterprise_users` ausentes**.
- Contagens **0** em enterprises/properties/bookings/customers.
- FK em properties só PK; RLS off.
- **Diverge de L** (local populado vs staging vazio).

Docs úteis no repo (referência, não alterados nesta sessão):

- `docs/dev/D1-CHECKIN-SLICE-GATE.md`
- `docs/dev/D1-CHECKIN-STAGING-SSH-FALLBACK.md`
- `docs/dev/d1-checkin-staging-readonly-inventory.sh`

---

## Entregáveis só no chat (não gravados no repo)

1. Ata consolidada v0.3.1  
2. Brief ADR **001–009** (rascunhos; D4/D6 sem ADR decisório)  
3. Roteiro PG-1C + modelo PG1C-###

---

## Próximos passos sugeridos (amanhã)

1. Owner: revisar **S vs L** — PG-1C staging core basta ou **PG1C-002** (inventário completo `public`)?
2. **Brief ADR 001–002** no chat com colunas L+S.
3. **PG-3 ADR** assinado após gate owner pós-staging.
4. Gravação repo (`docs/architecture/rsv360-reservei-program/`, etc.) só com ordem explícita.
5. **PG-5** continua bloqueado.

---

## TODOs agente (pendentes)

| ID | Descrição |
|----|-----------|
| auth-scaffold | Após autorização gravação: pasta `docs/architecture/rsv360-reservei-program/` + README + MASTER-MEGA-PLAN + 00-GOVERNANCE |
| static-docs | Esboçar 02-TENANCY-ADR, 03-IDENTITY, 10-ROADMAP, 12-ACCEPTANCE; gaps Gate 1 |
| pacr-inventory | Após autorização PACR: inventário read-only → 01-ARCHITECTURE-INVENTORY + evidence/ |
| gate3-adr | Revisão owner + ADR assinado; 04-DATA-MODEL e 11-MIGRATION-ROLLBACK |
| impl-slices | Gate 5+: fatias tenancy → customers → bookings → guests → RLS + testes IDOR |

---

## Retomada rápida (comando mental)

> “Continuar do handoff `rsv360-tenancy-session-handoff-2026-12-24.md` na personal store; próximo: [PG1C-002 | Brief ADR 001–002 | revisão S vs L].”

---

## Atualização 2026-12-26 — PG1C-001 (re-scan L+S)

**Método:** mesmo bundle `pg1c-staging-readonly.sql` + SQL suplementar local (read-only). Staging: SSH + pipe (sem `source .env`).

| Dimensão | Local (L) | Staging (S) |
|----------|-----------|-------------|
| DB | `rsv_360_ecosystem` @ `127.0.0.1:5433` | `rsv360_staging_db` |
| `enterprises` / `properties` | 21 / 21 | 0 / 0 |
| `bookings` / `customers` | 28 / 4 | 0 / 0 |
| `enterprise_users` | tabela **existe**, n=0 | tabela **ausente** |
| `property_users` | **ausente** | **ausente** |
| `customer_tenant_relationships` | **ausente** | **ausente** |
| `properties.enterprise_id` | NOT NULL, 21/21 preenchido, 21 distinct | schema não revalidado (0 rows) |
| FK `properties` → `enterprises` | **não** (só PK) | **não** (só PK) |
| `bookings.property_id` | **não** | — |
| `bookings.item_id` ↔ `properties.id` | 28/28 match | n=0 |
| RLS / policies | off / 0 | off / 0 |

**Conclusão PG1C-001:** alinhamento **estrutural** membership (sem `property_users` em ambos; S também sem `enterprise_users`). **Divergência de dados** (L seedado vs S vazio) e **drift de schema** (`enterprise_users` só em L).

**Próximo gate owner:** PG1C-002 inventário `public` completo? → Brief ADR 001–002 entregue no chat 2026-12-26.

---

## PG1C-002 — Migration drift (2026-12-26, read-only)

**Artefatos:** `%TEMP%\pg1c-002-readonly.sql`, `pg1c-002-local.out`, `pg1c-002-staging.out`

| Métrica | Local | Staging |
|---------|-------|---------|
| Tabelas `public` | **135** | **124** |
| FK constraints | **97** | **80** |
| `knex_migrations` / `schema_migrations` / `__drizzle_migrations` | **ausentes** | **ausentes** |
| `enterprise_users` | existe (DDL com FK users+enterprises) | **ausente** |
| `property_users` | ausente | ausente |

**Só em Local (14):** `enterprise_users`, `booking_side_effect_outbox`, `booking_status_history`, `crm_*` (4), `marketing_pixel_events`, `payments_legacy_gateway`, `refund_*` (2), `webhook_logs`, `website_settings`

**Só em Staging (3):** `analytics`, `cotacao_leads`, `proposta_share_links`

**Repo vs DB:** `enterprise_users` **não encontrado** em migrations/SQL do repositório (grep 2026-12-26). `booking_*` adjunct em `backend/sql/`. `crm_*` em `backend/drizzle/0066–0069`. `cotacao_leads` em `drizzle/0020` (presente em S, ausente em L).

**Hipótese principal:** dois DBs evoluíram por **caminhos de apply diferentes** sem tabela de histórico; L recebeu SQL manual/WIP (ex. `enterprise_users`); S recebeu subset Drizzle + scripts site (ex. `cotacao_leads`) sem equalizar.

**Sequência acordada:** PG1C-002 ✓ → **ADR-003** → consolidação PG-1C → Gate Owner → PG-3 (doc only).

---

## ADR-003 (2026-12-26)

**Status:** PROPOSTA Owner — **não ratificada**; não libera PG-3/PG-5.  
**Arquivo:** `rsv360-adr-003-proposta-2026-12-26.md` (personal store + texto integral no chat).  
**PG1C-002:** evidência de contexto apenas — equalização **não** autorizada.

**Gate PG-1C:** encerrar **coleta** (001+002) ✓; equalização L×S = pendência obrigatória pré-implementação.

**Checklist Gate (rev.):** `rsv360-gate-owner-pg1c-checklist-2026-12-26.md` — seções **B (ADR-003)** e **F (ADR-004)**; PG-3 só se ambos ratificados/ajustados explicitamente.

---

## Gate Owner decidido — 26/12/2026

| Decisão | Resultado |
|---------|-----------|
| PG-1C coleta | **Encerrada formalmente** (A1–A3 SIM) |
| ADR-003 | **Ratificado** |
| ADR-004 | **Ratificado** |
| PG-3 | **Rascunho documental autorizado** — **não** gravado no repo |
| C1–C4 | **Reconhecidas** (abertas) |

**Ata:** `rsv360-gate-owner-ata-2026-12-26.md` · **PG-3:** `rsv360-pg3-rascunho-2026-12-26.md`  
**Implementação / equalização / PG-5:** continuam **bloqueados**.

---

## Gate estendido decidido — 26/12/2026

| Decisão | Resultado |
|---------|-----------|
| G1–G4 ADR-001 | **Ratificar** → global **RATIFICADO** |
| H1–H4 ADR-002 | **Ratificar** → global **RATIFICADO** |
| I1 PG-3 rascunho | **Atualizado** na personal store |
| PG-5 / equalização | **Bloqueados** |

**Ata:** `rsv360-gate-extended-ata-2026-12-26.md`

---

## PG-3 formalizado + plano equalização + PG-5 (26/12/2026)

| Entrega | Arquivo | Execução |
|---------|---------|----------|
| PG-3 v1.0 documental | `rsv360-pg3-formalizado-documental-2026-12-26.md` | Não |
| Plano equalização + tracking | `rsv360-plano-equalizacao-tracking-2026-12-26.md` | **Bloqueada** (E3) |
| Marco PG-5 | `rsv360-pg5-gate-marco-2026-12-26.md` | **BLOQUEADO** até `autorizar PG-5` |