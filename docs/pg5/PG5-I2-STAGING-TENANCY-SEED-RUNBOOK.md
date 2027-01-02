# PG5 I2 — Runbook seed tenancy staging

**Gate:** token Owner `autorizo seed staging PG5 tenancy I2`  
**Escopo:** fixtures ENT-A/B, properties, memberships T-ADM (sem senhas no Git)  
**Não inclui:** Fase 2.2 (I3), deploy automático

## Pré-requisitos

1. `main` com I1 mergeado (`7137fa71`+).
2. Migrations aplicadas em staging (incl. `0070_tenancy_membership`).
3. Usuários **T-ADM-A** e **T-ADM-B** já criados em `users` (`role=manager`) — senhas só em env local/Zoho+RSV360 fora do repo.
4. Staff bootstrap: um `users.role=admin` para 4W-a quando `AUTH_STAFF_MEMBERSHIP_OPS=true`.

## Variáveis (staging — não commitar valores)

| Variável | Uso |
|----------|-----|
| `DATABASE_URL` | Conexão PostgreSQL staging |
| `PG5_STAGING_SEED_CONFIRM` | Deve ser `true` para executar o script |
| `PG5_T_ADM_A_EMAIL` | E-mail do user T-ADM-A (lookup por id) |
| `PG5_T_ADM_B_EMAIL` | E-mail do user T-ADM-B |
| `AUTH_ENTERPRISE_MEMBERSHIP_ENFORCEMENT` | `true` após seed + membership (reinício app) |
| `AUTH_STAFF_MEMBERSHIP_OPS` | `true` para bootstrap staff membership API |

## Execução (artefato versionado)

```bash
cd backend
export PG5_STAGING_SEED_CONFIRM=true
# export DATABASE_URL=...  # somente no ambiente staging seguro
# export PG5_T_ADM_A_EMAIL=...
# export PG5_T_ADM_B_EMAIL=...
npm run seed:pg5-tenancy-staging
```

SQL aplicado: `backend/drizzle/seeds/pg5-tenancy-fixtures-staging.sql` (idempotente).

## Critérios de saída I2 (evidência)

1. Query id-only: duas enterprises `metadata.pg5_fixture` ENT-A/ENT-B e properties PROP-A1/PROP-B1.
2. `enterprise_users` ativos para T-ADM-A → ENT-A, T-ADM-B → ENT-B.
3. Login com enforcement ON emite `enterpriseId` = `ent_<id>` correto (evidência mascarada no user store).
4. Registrar em user store privado — sem PII, tokens ou senhas.

## Rollback (human review)

- Revogar memberships (`status=revoked`) ou remover linhas fixture identificadas por `metadata.pg5_fixture`.
- Não usar `DELETE` em massa sem `WHERE` restritivo a fixtures PG5.