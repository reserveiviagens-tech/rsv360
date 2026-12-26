# PG-5 — Roadmap de implementação (fatias)

**Gate Owner:** `autorizar PG-5` registrado em **26/12/2026** (sequência “todos em ordem”).  
**Estado nesta rodada:** planejamento **aprovado**; **nenhum patch de código tenancy** entregue aqui.

## Bloqueios antes da fatia 1 em PR

| # | Item |
|---|------|
| B1 | E3.2 migrate / equalização com pré-flight Drizzle (ver `evidence/E3-EXECUTION-LOG-2026-12-26.md`) |
| B2 | PG3-P04 origem `enterprise_users` fechada ou ADR de exceção |
| B3 | Estratégia de branch/WIP (`feat/pacr-d1-d2-d3-architecture`) reconciliada pelo Owner |

## Fatias sugeridas (uma PR cada)

1. **PG-5-tracking** — baseline `__drizzle_migrations` + procedimento ops (sem feature)  
2. **PG-5-tenancy-ddl** — `enterprise_users` / `property_users` versionados + FK meta ADR-001 (gate dados)  
3. **PG-5-membership-sql** — repository SQL-first; remover Map como autoridade (ADR-002)  
4. **PG-5-authorized-context** — contexto pós-JWT; remover fallback `propertyId=1` (ADR-004)  
5. **PG-5-customer-relationship** — `customer_tenant_relationships` (ADR-003)  
6. **PG-5-rls-phase2** — conforme ata (adiado)  
7. **PG-5-tests-idor** — matriz enterprise + testes regressão

## Gatilho por fatia

Instrução explícita: `autorizar fatia PG-5-<nome>` (ex.: `PG-5-tracking`).

## Validação por PR

`npm run lint` · `npm run test` · `npm run build` · `npm run type-check` + CI slice gate.