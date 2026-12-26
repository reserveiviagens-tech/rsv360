# RSV360 — ATA DO GATE OWNER

**PG-1C + ADR-003 + ADR-004**  
**Data:** 26/12/2026  
**Responsável:** Owner RSV360 (decisão explícita no chat)  
**Base:** PG1C-001, PG1C-002, checklist Gate, propostas ADR-003/004, preparação Etapa 1 Cursor

**Classificação:** GATE DECIDIDO — PG-3 DOCUMENTAL AUTORIZADO  
**Não autoriza:** equalização, migrations, código, ambientes, PG-5, membership/RLS em runtime

---

## A — Coleta PG-1C

| Item | Decisão Owner |
|------|----------------|
| A1 — PG1C-001 suficiente para arquitetura documental | **SIM** |
| A2 — PG1C-002 suficiente para encerrar coleta de drift | **SIM** |
| A3 — Coleta não autoriza equalização | **SIM** |

**Resultado:** **PG-1C encerrado formalmente** (coleta).

**Ressalva:** encerramento ≠ correção de drift, equalização L×S, nem evidência de Produção.

---

## B — ADR-003 (Customer global + relationship por Property)

| Item | Decisão |
|------|---------|
| B1 | **RATIFICAR** |
| B2 | **RATIFICAR** |
| B3 | **RATIFICAR** |
| **Global** | **RATIFICADO** |

**Ressalvas preservadas:** Customer ≠ authz operacional; âncora Property; ausência de tabela ≠ ausência de toda lógica; `item_id` empírico; histórico ambíguo sem associação automática.

---

## F — ADR-004 (AuthorizedContext)

| Item | Decisão |
|------|---------|
| F1 | **RATIFICAR** |
| F2 | **RATIFICAR** |
| F3 | **RATIFICAR** (eliminação **conceitual** de fallback `propertyId=1`; não remoção técnica neste gate) |
| F4 | **RATIFICAR** |
| **Global** | **RATIFICADO** |

**Ressalvas:** JWT/membership no servidor; headers não provam authz; fallbacks **ainda presentes** no código até implementação autorizada.

---

## C — Pendências (reconhecido ≠ resolvido)

| Item | Decisão |
|------|---------|
| C1 Plano equalização L×S | **RECONHECIDO** |
| C2 Tracking formal migrations | **RECONHECIDO** |
| C3 Re-inventário pós-equalização | **RECONHECIDO** |
| C4 Origem `enterprise_users` em L | **RECONHECIDO** |

---

## E — Resultado final

| Marco | Estado |
|-------|--------|
| PG-1C | **ENCERRADO FORMALMENTE** (coleta) |
| ADR-003 | **RATIFICADO** |
| ADR-004 | **RATIFICADO** |
| PG-3 | **AUTORIZADO — RASCUNHO DOCUMENTAL** |
| ADR-001 / ADR-002 | **Pendentes — Gate estendido** |

**Manifestação Owner (literal):** aprovação integral das recomendações; PG-3 exclusivamente como rascunho documental.

---

## Limites (esta ata NÃO autoriza)

Equalização schema · migrations/DDL/DML · tracking em ambientes · backfill/seed · código/repo · Local/Staging/Produção · Membership SQL-first ativo · RLS · **PG-5**

---

**Registrado por:** Cursor AI a pedido do Owner (consolidação documental).  
**Pacote PG-3:** `rsv360-pg3-rascunho-2026-12-26.md`