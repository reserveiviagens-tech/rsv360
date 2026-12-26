# Gate Owner — ESTENDIDO (ADR-001 + ADR-002)

**Data preparação:** 26/12/2026  
**Pré-requisito:** Gate principal decidido (`rsv360-gate-owner-ata-2026-12-26.md`) — PG-1C encerrado; ADR-003/004 ratificados; PG-3 rascunho autorizado.

**Tipo:** decisão documental — **não** autoriza equalização, migrations, código, PG-5.

**Distinção:** ratificar ADR-001/002 **não** resolve PG3-P01–P04 nem substitui PG-3 formalizado no repo.

---

## Contexto fixo (já decidido)

| Item | Estado |
|------|--------|
| PG-1C coleta | Encerrada |
| ADR-003 / ADR-004 | Ratificados |
| PG3-P01–P04 | Abertas |
| PG-5 | Bloqueado |

---

## G — ADR-001 Enterprise tenant B2B

| # | Critério | ☐ Ratificar | ☐ Ajustar | ☐ Rejeitar | ☐ Adiar |
|---|----------|-------------|-----------|------------|---------|
| G1 | Enterprise = tenant B2B; portfólio **1:N** properties; `enterprise_id` obrigatório | | | | |
| G2 | **Meta** FK properties→enterprises (decisão de negócio G1 ≠ deploy de FK; requer validação de dados + gate de implementação) | | | | |
| G3 | Sem auto-enterprise por property / sem tenant default “1” como política | | | | |
| G4 | Gaps PG1C (dois modelos property, drift L×S) aceitos como base documental | | | | |

**Ajustes ADR-001:**

```
(notas)
```

**Decisão global ADR-001:** ☐ Ratificado ☐ Ajustado ☐ Rejeitado ☐ Adiado

---

## H — ADR-002 Membership SQL-first

| # | Critério | ☐ Ratificar | ☐ Ajustar | ☐ Rejeitar | ☐ Adiar |
|---|----------|-------------|-----------|------------|---------|
| H1 | `enterprise_users` + `property_users` como fonte de verdade | | | | |
| H2 | Revogação **imediata de autorização** (próximo request); revogação enterprise bloqueia Properties; sem Map/fallback como autoridade | | | | |
| H3 | Alinhamento com ADR-004 (contexto só após membership SQL) | | | | |
| H4 | Dependência explícita PG3-P01–P04 antes de qualquer implementação | | | | |

**Ajustes ADR-002:**

```
(notas)
```

**Decisão global ADR-002:** ☐ Ratificado ☐ Ajustado ☐ Rejeitado ☐ Adiado

---

## I — Impacto no PG-3 (documental)

| Item | ☐ Sim | ☐ Não |
|------|-------|-------|
| I1 | Após G/H, autorizar **atualizar rascunho** PG-3 na personal store (ainda sem repo) | |
| I2 | ADR-001/002 rejeitados ou adiados impedem “PG-3 completo” até novo gate | |

---

## J — Assinatura Owner (Gate estendido)

| Campo | Valor |
|-------|--------|
| Data | |
| ADR-001 | ☐ Ratificado ☐ Ajustado ☐ Rejeitado ☐ Adiado |
| ADR-002 | ☐ Ratificado ☐ Ajustado ☐ Rejeitado ☐ Adiado |
| Atualizar PG-3 rascunho | ☐ Sim ☐ Não |

**Nota:** ratificação aqui **não** autoriza PG-5, equalização, migrations ou gravação repo.

---

**Briefs:** `rsv360-adr-001-proposta-2026-12-26.md`, `rsv360-adr-002-proposta-2026-12-26.md`