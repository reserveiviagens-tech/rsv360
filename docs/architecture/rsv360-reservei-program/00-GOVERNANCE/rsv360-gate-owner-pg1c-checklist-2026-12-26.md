# Gate Owner — PG-1C + ADR-003 + ADR-004 (checklist)

**Data:** 2026-12-26 (rev. seção F)  
**Tipo:** decisão documental — **não** autoriza implementação, equalização, PG-5 ou PG-3 assinado automático

**Distinção obrigatória:** coleta concluída ≠ proposta ratificada ≠ autorização de execução.

---

## Estado de referência (pré-gate)

| Marco | Estado |
|-------|--------|
| PG1C-001 e PG1C-002 | Coleta concluída |
| Encerramento formal PG-1C | Pendente deste Gate |
| ADR-003 | Proposta — aguardando decisão |
| ADR-004 | Proposta — aguardando decisão |
| PG-3 | Bloqueado até decisão explícita por ADR |
| Equalização L×S + tracking | Pendências pré-implementação (não autorizadas) |
| PG-5 | Bloqueado |

---

## A. Encerramento da coleta PG-1C

| # | Pergunta | ☐ Sim | ☐ Não | ☐ Ajuste |
|---|----------|-------|-------|----------|
| A1 | PG1C-001 (núcleo tenancy L×S) é evidência suficiente para arquitetura documental? | | | |
| A2 | PG1C-002 (135 vs 124 tabelas, sem `__drizzle_migrations`) é suficiente para fechar **coleta** de drift? | | | |
| A3 | PG1C-002 **não** autoriza equalização — apenas registra pendência? (confirmar entendimento) | | | |

**Evidência anexa:** handoff `rsv360-tenancy-session-handoff-2026-12-24.md` (PG1C-001/002); ADRs em `rsv360-adr-003-proposta-2026-12-26.md`, `rsv360-adr-004-proposta-2026-12-26.md`

---

## B. ADR-003 — Customer global + relationship por Property

| # | Critério | ☐ Ratificar | ☐ Ajustar | ☐ Rejeitar | ☐ Adiar |
|---|----------|-------------|-----------|------------|---------|
| B1 | Princípios §2: Customer global; `property_id` âncora; sem membership derivado de Customer | | | | |
| B2 | Isolamento §5: sem cross-property; headers não provam authz | | | | |
| B3 | Gaps/riscos §6–7 aceitos como base para documentação PG-3 (sem implementação) | | | | |

**Se Ajustar (ADR-003):**

```
(notas do owner)
```

**Decisão global ADR-003 (uma opção):** ☐ Ratificado ☐ Ajustado (com notas) ☐ Rejeitado ☐ Adiado

---

## F. ADR-004 — AuthorizedContext

| # | Critério | ☐ Ratificar | ☐ Ajustar | ☐ Rejeitar | ☐ Adiar |
|---|----------|-------------|-----------|------------|---------|
| F1 | Contrato **server-side** após JWT validado **e** membership autorizado (SQL-first quando ADR-002 existir) | | | | |
| F2 | Headers (`x-property-id`, etc.) como **indicadores**, nunca prova de autorização | | | | |
| F3 | Remoção **conceitual** dos fallbacks `propertyId = 1` (escopo futuro; não autoriza patch neste gate) | | | | |
| F4 | Dependência explícita de Membership SQL-first (ADR-002) e coerência com ADR-003 (Customer ≠ contexto operador) | | | | |

**Se Ajustar (ADR-004):**

```
(notas do owner)
```

**Decisão global ADR-004 (uma opção):** ☐ Ratificado ☐ Ajustado (com notas) ☐ Rejeitado ☐ Adiado

---

## C. Condições pendentes obrigatórias (pré-implementação)

Marcar **reconhecido** (não resolve neste gate):

| # | Condição | ☐ Reconhecido |
|---|----------|---------------|
| C1 | Plano de equalização schema Local × Staging | |
| C2 | Tracking formal de migrations (`__drizzle_migrations` ou equivalente auditável) | |
| C3 | Re-inventário pós-equalização antes de fatias PG-5 | |
| C4 | `enterprise_users` órfão em L (fora do repo) — origem a documentar antes de membership | |

---

## D. Encaminhamento PG-3 (sem auto-liberação)

| Item | Regra |
|------|--------|
| Pacote PG-3 (rascunho textual) | Somente se **ADR-003 e ADR-004** tiverem decisão global **Ratificado** ou **Ajustado** registrada em **B e F** |
| ADR-001 / ADR-002 | Continuam propostas — PG-3 pode listá-los como pendentes de gate próprio ou mesmo gate estendido (decisão Owner) |
| PG-3 assinado no repo | Requer ordem explícita de gravação; **não** é consequência automática deste checklist |
| PG-5 / código / migrations / equalização | **Bloqueado** até condições C* + ADRs assinados + gates de implementação |

---

## E. Assinatura Owner (sessão única de Gate)

| Campo | Valor |
|-------|--------|
| Nome | |
| Data | |
| **PG-1C coleta** | ☐ Encerrada (A1–A3) ☐ Insuficiente: _____________ |
| **ADR-003** | ☐ Ratificado ☐ Ajustado ☐ Rejeitado ☐ Adiado |
| **ADR-004** | ☐ Ratificado ☐ Ajustado ☐ Rejeitado ☐ Adiado |
| **PG-3 rascunho** | ☐ Autorizado preparar (somente chat/store) ☐ Não (especificar) |

**Nota:** nenhuma linha acima autoriza execução técnica, equalização L×S, alteração de repositório ou ambientes.