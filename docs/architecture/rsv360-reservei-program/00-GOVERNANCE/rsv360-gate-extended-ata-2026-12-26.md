# RSV360 — ATA DO GATE OWNER ESTENDIDO

**ADR-001 + ADR-002**  
**Data:** 26/12/2026  
**Gatilho Owner:** instrução literal **“registrar gate estendido”** (chat)  
**Base:** PG1C encerrado; ADR-003/004 ratificados; análise técnica G1–H4 (26/12); parecer preliminar Owner favorável com ressalvas FK e revogação authz

**Classificação:** GATE ESTENDIDO DECIDIDO — atualização PG-3 rascunho na personal store autorizada  
**Não autoriza:** equalização, migrations, código, ambientes, PG-5

---

## G — ADR-001 Enterprise tenant B2B

| Item | Decisão Owner |
|------|----------------|
| G1 — Enterprise B2B; 1:N; `enterprise_id` obrigatório | **RATIFICAR** |
| G2 — Meta FK (negócio ≠ deploy FK; gate implementação) | **RATIFICAR** |
| G3 — Sem auto-enterprise / sem tenant default “1” | **RATIFICAR** |
| G4 — Gaps PG1C como base documental | **RATIFICAR** |
| **Global ADR-001** | **RATIFICADO** |

**Ressalvas registradas:** FK é meta pós-validação de dados; fallbacks em código permanecem até PG-5; P não coletada; drift L×S aberto (PG3-P01–P04).

---

## H — ADR-002 Membership SQL-first

| Item | Decisão Owner |
|------|----------------|
| H1 — `enterprise_users` + `property_users` fonte de verdade | **RATIFICAR** |
| H2 — Revogação imediata authz; enterprise bloqueia Properties; sem Map/fallback | **RATIFICAR** |
| H3 — Alinhamento ADR-004 | **RATIFICAR** |
| H4 — PG3-P01–P04 antes de implementação | **RATIFICAR** |
| **Global ADR-002** | **RATIFICADO** |

**Ressalvas:** modelo alvo ≠ estado L/S atual; `enterprise_users` L órfão (PG3-P04); implementação membership bloqueada.

---

## I — Impacto PG-3 (documental)

| Item | Decisão |
|------|---------|
| I1 — Atualizar rascunho PG-3 na personal store | **SIM** (executado neste registro) |
| I2 — Rejeição/adiamento impediria PG-3 completo | **Reconhecido** (não aplicável — ambos ratificados) |

---

## J — Registro final

| Marco | Estado |
|-------|--------|
| ADR-001 | **RATIFICADO** |
| ADR-002 | **RATIFICADO** |
| PG-3 rascunho | **Atualizado** (`rsv360-pg3-rascunho-2026-12-26.md`) |
| PG-5 / equalização / repo | **Bloqueados** |

**Limites:** esta ata não autoriza execução técnica, gravação no repositório Git, nem alteração de Local/Staging/Produção.

**Ata gate principal vinculada:** `rsv360-gate-owner-ata-2026-12-26.md`