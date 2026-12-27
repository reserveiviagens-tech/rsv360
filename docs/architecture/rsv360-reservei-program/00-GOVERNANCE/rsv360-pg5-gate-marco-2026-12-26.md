# RSV360 — Marco PG-5 (Gate de implementação)

**Estado:** **AUTORIZADO (planejamento fatias)** — 26/12/2026  
**Ordem Owner:** `autorizar PG-5` na sequência “todos em ordem” — ver `OWNER-AUTHORIZATION-2026-12-26.md`  
**Implementação código:** **não iniciada** nesta rodada (bloqueios B1–B3 em `10-IMPLEMENTATION-ROADMAP.md`)

---

## 1. O que é PG-5

Fase de **implementação técnica controlada** (código, migrations aplicadas, remoção de fallbacks, membership SQL-first, materialização ADR-003, etc.) em fatias com testes — conforme governança enterprise (PR policy, CI slice gate, sem auto-merge).

**PG-5 ≠** formalização documental PG-3 (já feita na personal store).  
**PG-5 ≠** plano equalização (documentado separadamente).

---

## 2. Pré-requisitos obrigatórios (todos)

| # | Pré-requisito | Status |
|---|---------------|--------|
| P1 | PG-1C encerrado | OK |
| P2 | ADR-001–004 ratificados documentalmente | OK |
| P3 | PG-3 formalizado documental (personal store) | OK |
| P4 | PG3-P01 plano equalização | Documentado |
| P5 | PG3-P02 tracking definido (T1 proposto) | Documentado |
| P6 | PG3-P03 re-inventário pós-equalização | **Pendente** |
| P7 | PG3-P04 origem `enterprise_users` | **Fechado** — `evidence/PG3-P04-ENTERPRISE-USERS-ORIGIN.md` |
| P8 | Equalização E3 executada **ou** Owner dispensa por escrito | **Staging migrate OK** (26/12); L + adjunct tables pendentes |
| P9 | Working tree / branch strategy para fatias (WIP atual reconciliado) | **Pendente Owner** |
| P10 | Ordem explícita Owner: **`autorizar PG-5`** ou fatia nomeada | **PG-5 geral OK**; fatia nomeada para PR |

---

## 3. Fatias sugeridas (somente após gate PG-5)

Ordem indicativa — **não autorizada**:

1. Tracking + schema tenancy (`enterprise_users`, `property_users`, FK meta ADR-001)  
2. Membership repository SQL + remoção Map (ADR-002)  
3. AuthorizedContext unificado + remoção fallback `1` (ADR-004)  
4. `customer_tenant_relationships` + escopo CRM (ADR-003)  
5. RLS fase 2 (ata — adiado)  
6. Testes IDOR / enterprise matrix

Cada fatia: PR pequena, CI verde, gate slice, **sem** misturar equalização com feature.

---

## 4. Gatilhos Owner

| Frase | Significado |
|-------|-------------|
| **`autorizar PG-5`** | Abre planejamento de fatias + permite patches no repo sob regras enterprise |
| **`autorizar fatia PG-5-<nome>``** | Escopo único (ex.: tracking-only) |
| **`autorizar execução equalização E3`** | Só DB/schema drift — **não** abre PG-5 completo automaticamente |

---

## 5. Proibições persistentes (até revisão política)

- Auto-merge PR  
- Deploy produção / staging mutável sem gate  
- `MULTI_PROPERTY_USE_DB` sem ordem  
- Desabilitar auth/testes para green build  
- Editar `.env` / secrets

---

## 6. Registro

**PG-5:** autorizado para **roadmap e fatias sequenciais**; primeira PR aguarda gate E3 + `autorizar fatia PG-5-<nome>`.

**Referências:** `rsv360-pg3-formalizado-documental-2026-12-26.md`, `rsv360-plano-equalizacao-tracking-2026-12-26.md`

---

## 7. Atualização 2026-12-27

O conteúdo acima registra o estado de 26/12/2026 e foi preservado como histórico.

- As fatias PG-5 de tracking, DDL, membership SQL-first, AuthorizedContext, relacionamento de clientes, testes IDOR e RLS 2a foram integradas nos PRs #671–#675.
- As migrations 0070–0072 foram aplicadas em L e S (#678).
- Restore e restore + migrate foram testados em bancos efêmeros (#679 e #680).
- Gate 4 aguarda decisão formal do Owner. A reconciliação do VPS é uma trilha separada.
- Fase 5 e RLS 2b operacional continuam bloqueados.

Estado atual e próximas etapas: [MASTER-MEGA-PLAN-CONCLUSION-PG5.md](../MASTER-MEGA-PLAN-CONCLUSION-PG5.md).
