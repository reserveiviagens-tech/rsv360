# PG-5 — Reconciliação pós-merge

Data de referência: 26/12/2026  
Repositório: `reserveiviagens-tech/rsv360`  
Base: `main`  
Commit consolidado: `1c7e61f5b3c5afc3edca6f18d840eea1f4cfd745`

## Merges confirmados

| PR | Entrega | Merge commit | Estado |
|---|---|---|---|
| #673 | Membership SQL-first / property_users | `d684c7048d19818a95ef18b0999dfe9aa4b72df9` | MERGED |
| #674 | AuthorizedContext / enterprise_users | `99d23865b9343db1dbd70e1246b8ddba876c42ec` | MERGED |
| #675 | Customer relationships / IDOR / RLS prep | `1c7e61f5b3c5afc3edca6f18d840eea1f4cfd745` | MERGED |

## Artefatos versionados verificados em main

- `backend/drizzle/0070_tenancy_membership.sql`: cria membership SQL-first, FKs, unique constraints, índices e guarda para estrutura órfã legada de enterprise_users.
- `backend/drizzle/0071_customer_tenant_relationships.sql`: cria relação comercial Customer–Property–Enterprise, FKs, unique, índices e trigger de coerência Enterprise/Property.
- `backend/drizzle/0072_rls_phase2_prep.sql`: habilita RLS e cria policies phase-2a permissivas (`USING (true)`, `WITH CHECK (true)`).
- `backend/drizzle/meta/_journal.json`: tags 0070, 0071 e 0072 nos índices 69–71.
- `backend/src/__tests__/unit/pg5-idor-tenancy-matrix.test.ts`: matriz de testes para membership, cross-property e separação entre relacionamento comercial e autorização operacional.

O relato do PR #675 informa 21 testes PG-5 relacionados aprovados localmente. Este documento não declara CI verde sem evidência de execução/status.

## Código versus ambientes

| Camada | Estado |
|---|---|
| Código em main | PRs #673–#675 merged |
| Journal Drizzle | Tags 0070–0072 presentes |
| Local (L) | Não validado após os merges |
| Staging (S) | Não validado após os merges |
| Produção (P) | Fora do escopo |
| RLS 2b restritivo | Pendente; não faz parte do prep |

Baseline PG1C-003 anterior aos merges: L com 135 tabelas públicas, 97 FKs e 67 registros de tracking; S com 124 tabelas, 80 FKs e 62 registros. Esses números não provam o estado pós-migrations.

## Interpretação de RLS

A migration 0072 habilita RLS com policies permissivas `true`. Isso não é enforcement restritivo nem isolamento por RLS concluído. Não ativar policies restritivas, `rsv360.rls_enforce` ou fase 2b sem runbook, revisão e autorização explícita do Owner.

## Validação autorizada

O Owner autorizou coleta read-only em L/S e entrega de TSVs mascarados. O procedimento está em `PG5-READONLY-VALIDATION-SL-2026-12-26.md`.

Bloqueios preservados: sem migrate, DDL, DML, seed, backfill, upsert, smoke de escrita, alteração de configuração/feature flag, produção ou RLS 2b.

A classificação L/S só será feita após revisão dos TSVs. Resultado possível: CONFIRMADO, PARCIAL, NÃO APLICADO, DIVERGENTE ou INCONCLUSIVO. Ausência de evidência não será convertida em sucesso.

Este documento é reconciliação documental; não é ADR novo, não ratifica ADR-001/002 e não libera operações além da coleta read-only expressamente autorizada.
