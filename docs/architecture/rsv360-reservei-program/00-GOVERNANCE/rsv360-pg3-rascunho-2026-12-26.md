# RSV360 — PG-3 Pacote de Formalização Arquitetural

**Estado:** **SUPERSEDED** — ver `rsv360-pg3-formalizado-documental-2026-12-26.md` (v1.0-documental, 26/12/2026)  
**Histórico:** RASCUNHO DOCUMENTAL — não assinado no repositório  
**Autorização:** Gate Owner 26/12/2026 + Gate estendido 26/12/2026  
**Atualizado:** 26/12/2026 pós `rsv360-gate-extended-ata-2026-12-26.md`
**Execução técnica:** **Não autorizada**  
**Repo / ambientes:** sem gravação ou alteração por este pacote

---

## 1. Objetivo

Formalizar documentalmente as decisões do Gate PG-1C, separando:

- Decisões de negócio (ata v0.3.1) vs ADRs ratificados neste gate  
- Evidências C / L / S / P  
- Pendências e condições pré-implementação  
- Bloqueios mantidos

---

## 2. Ratificados neste Gate

### ADR-003 — Customer global e relacionamento por Property

**Status:** RATIFICADO PELO OWNER (26/12/2026)

- Customer = identidade global  
- Relacionamento comercial ancorado em **Property** (`property_id`)  
- `enterprise_id` coerente com Enterprise da Property  
- Relacionamento **não** concede authz operacional  
- Sem cross-property por relacionamento  
- Histórico ambíguo: sem associação automática  

### ADR-004 — AuthorizedContext

**Status:** RATIFICADO PELO OWNER (26/12/2026)

- Contexto autorizado **server-side** após JWT + membership  
- Headers = indicadores, **não** prova  
- Fallback `propertyId = 1` **invalidez conceitual** (remoção só com PG-5 autorizado)  
- Dependência **Membership SQL-first** (ADR-002) — **ratificado** (gate estendido)

### ADR-001 — Enterprise como tenant B2B

**Status:** RATIFICADO PELO OWNER (gate estendido 26/12/2026)

- Enterprise = tenant B2B; portfólio **1:N** Properties  
- `enterprise_id` obrigatório (**negócio**, distinto de deploy de FK)  
- **Meta:** FK properties→enterprises após validação de dados + gate de implementação  
- Sem auto-enterprise; sem tenant default “1” como política  
- Gaps PG1C aceitos como base documental (drift L×S permanece pendente)

### ADR-002 — Membership SQL-first

**Status:** RATIFICADO PELO OWNER (gate estendido 26/12/2026)

- `enterprise_users` + `property_users` = fonte de verdade (modelo alvo)  
- Revogação **imediata de autorização**; revogação enterprise bloqueia Properties  
- Sem Map/fallback como autoridade; alinhado ADR-004  
- Implementação bloqueada até PG3-P01–P04 e gate PG-5 explícito

---

## 3. ADRs — resumo documental

| ADR | Status |
|-----|--------|
| 001 Enterprise | **Ratificado** |
| 002 Membership | **Ratificado** |
| 003 Customer / relationship | **Ratificado** (gate principal) |
| 004 AuthorizedContext | **Ratificado** (gate principal) |

---

## 4. Evidências consolidadas (referência)

**PG1C-001:** L 21/21; S vazio; `enterprise_users` L sim/S não; `property_users` ausente; sem `customer_tenant_relationships`; sem FK properties→enterprises; RLS off.

**PG1C-002:** L 135 tab / 97 FK; S 124 / 80; sem `__drizzle_migrations` (e afins) em L e S; Drizzle canônico no repo; drift 14+3 tabelas; origem `enterprise_users` **indeterminada**.

**Limitações:** P não coletada; S só DB; WIP extenso na branch `feat/pacr-d1-d2-d3-architecture` @ HEAD `ae6c29cb…`.

---

## 5. Pendências obrigatórias (PG3-P01…)

| ID | Pendência | Estado |
|----|-----------|--------|
| PG3-P01 | Plano equalização L×S | Aberta |
| PG3-P02 | Tracking formal migrations | Aberta |
| PG3-P03 | Re-inventário pós-equalização | Aberta |
| PG3-P04 | Origem `enterprise_users` em L | Aberta |
| PG3-P05 | Validar membership SQL-first | Bloqueada |
| PG3-P06 | Validar AuthorizedContext C+L+S | Bloqueada |

---

## 6. Ordem futura (nenhuma etapa auto-autorizada)

1. ~~Gate estendido ADR-001 / ADR-002~~ **concluído** (26/12/2026)  
2. Plano equalização + tracking  
3. Autorização explícita execução técnica  
4. Execução controlada + re-inventário  
5. Gate de implementação (PG-5)

---

## 7. Bloqueios contínuos

PG-5 · migrations · backfill · seeds · equalização · código (salvo ordem) · Membership/RLS ativos · Staging/Produção

---

## 8. Encerramento documental PG-3 (futuro)

Formalização **no repo** só após: revisão Owner, consistência ADRs↔ata, lista ratificados/pendentes, **aprovação documental explícita** e ordem de gravação.

**Hoje:** RASCUNHO em personal store + chat — **não** equivale a ADR assinado em `docs/architecture/`.

---

**Atas vinculadas:** `rsv360-gate-owner-ata-2026-12-26.md`, `rsv360-gate-extended-ata-2026-12-26.md`