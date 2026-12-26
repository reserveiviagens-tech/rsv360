# RSV360 — PG-3 Formalização Arquitetural (documental)

**Versão:** 1.0-documental  
**Data:** 26/12/2026  
**Estado:** **FORMALIZADO DOCUMENTAL** (personal store + chat)  
**Não é:** ADR assinado no repositório · não autoriza implementação

**Substitui/evolui:** `rsv360-pg3-rascunho-2026-12-26.md` (conteúdo consolidado aqui)

---

## 0. Trilha de governança

| Marco | Data | Artefato |
|-------|------|----------|
| PG1C-001/002 | 26/12 | Handoff + coleta read-only |
| Gate principal | 26/12 | `rsv360-gate-owner-ata-2026-12-26.md` |
| Gate estendido | 26/12 | `rsv360-gate-extended-ata-2026-12-26.md` |
| PG-3 formalizado | 26/12 | **este documento** |
| Equalização (plano) | 26/12 | `rsv360-plano-equalizacao-tracking-2026-12-26.md` |
| PG-5 | 26/12 | **AUTORIZADO (fatias)** — `rsv360-pg5-gate-marco-2026-12-26.md` |
| PG1C-003 / repo | 26/12 | `docs/architecture/rsv360-reservei-program/` |

---

## 1. Objetivo

Consolidar **decisões arquiteturais ratificadas**, **evidências**, **pendências** e **bloqueios**, como base única para revisão Owner e eventual gravação futura no repo — **sem** execução técnica.

---

## 2. ADRs ratificados (documental)

### ADR-001 — Enterprise tenant B2B

- Enterprise = tenant B2B; **1:N** Properties; `enterprise_id` obrigatório (negócio).
- **Meta FK** properties→enterprises: gate de implementação separado, após validação de dados.
- Sem auto-enterprise; sem política de tenant default `1`.
- Drift L×S documentado; não equalizado.

### ADR-002 — Membership SQL-first

- `enterprise_users` + `property_users` = fonte de verdade (alvo).
- Revogação imediata de **autorização**; revogação enterprise bloqueia Properties.
- Proibido Map/fallback como autoridade; coerente com ADR-004.
- Implementação: bloqueada (PG3-P01–P04 + PG-5).

### ADR-003 — Customer global + relationship por Property

- Customer identidade global; relacionamento comercial ancorado em `property_id`.
- Sem authz operacional derivada; sem cross-property; histórico ambíguo sem auto-vínculo.

### ADR-004 — AuthorizedContext

- Contexto server-side pós JWT + membership; headers = hint.
- Fallback `propertyId=1` inválido conceitualmente até remoção em PG-5 autorizado.

---

## 3. Matriz de consistência (revisão PG-3)

| Verificação | Status |
|-------------|--------|
| ADR-001 ↔ ADR-003 (enterprise vs customer) | OK |
| ADR-002 ↔ ADR-004 (membership antes de contexto) | OK |
| ADR-003 ↔ ADR-004 (customer ≠ operador) | OK |
| Evidência PG1C suporta gaps declarados | OK |
| Equalização executada | **Não** — pendente PG3-P01 |
| Produção evidenciada | **Não** |
| Repo Git atualizado | **Não** — por design |

---

## 4. Evidências (referência PG-1C)

- **L:** 135 tabelas; 21/21 enterprises/properties; `enterprise_users` vazia; sem `property_users`; sem `customer_tenant_relationships`; sem FK properties→enterprises.
- **S:** 124 tabelas; dados zerados; sem `enterprise_users`/`property_users`.
- **Tracking:** `drizzle.__drizzle_migrations` — L **67**, S **62**; sem tracking em `public` (PG1C-003).
- **C:** fallbacks `propertyId=1`; Map membership; CRM Next global; modelo property duplo (001 vs repository).
- **P:** não coletada.

---

## 5. Pendências obrigatórias

| ID | Descrição | Estado |
|----|-----------|--------|
| PG3-P01 | Plano equalização L×S | Plano documental criado |
| PG3-P02 | Tracking formal migrations | Incluído no plano |
| PG3-P03 | Re-inventário pós-equalização | Futuro |
| PG3-P04 | Origem `enterprise_users` L | Aberta |
| PG3-P05 | Validar membership SQL-first | Bloqueada (PG-5) |
| PG3-P06 | Validar AuthorizedContext | Bloqueada (PG-5) |

---

## 6. Bloqueios (inalterados)

Equalização executada · migrations · backfill · seeds · alteração código/repo · Staging/Produção · `MULTI_PROPERTY_USE_DB` · **PG-5** · RLS ativo

---

## 7. Encerramento documental PG-3

| Nível | Estado |
|-------|--------|
| Rascunho | Superado por este v1.0-documental |
| Formalizado (personal store) | **Concluído** 26/12/2026 |
| Publicado no repo (`docs/architecture/…`) | **Concluído** 26/12/2026 |
| Assinatura / GO implementação | **Pendente** gate PG-5 |

---

## 8. Checklist revisão Owner (opcional)

- [ ] Conteúdo ADR-001–004 reflete decisões das atas  
- [ ] Pendências PG3-P01–P04 aceitas como pré-requisito PG-5  
- [ ] Autorizar gravação PG-3 no repo (instrução separada)  
- [ ] Autorizar início equalização (instrução separada — **não** PG-5 completo)

**Atas:** `rsv360-gate-owner-ata-2026-12-26.md`, `rsv360-gate-extended-ata-2026-12-26.md`