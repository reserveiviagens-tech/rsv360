# PG-5-membership-sql — evidence

## Escopo

- `PropertyRepository`: leitura/escrita de `property_users` via SQL quando `MULTI_PROPERTY_USE_DB=true` e `DATABASE_URL` definido; Map só em `NODE_ENV=test` ou fallback após falha de init.
- Removido runtime DDL de `property_users` (autoridade em Drizzle `0070_tenancy_membership.sql`).
- Removido bypass “primeira property ativa como owner” e `getDefaultPropertyForUser` → `1`.
- `tenant.middleware` / `TenantService`: sem fallback `propertyId=1`; contexto ausente → `403` / `null`.

## Pré-requisito ops

1. `npm run migrate:preflight` + `npm run migrate` até journal **70** (S/L).
2. `MULTI_PROPERTY_USE_DB=true` apenas após migrate.
3. Opcional PG1C-003: `docs/architecture/rsv360-reservei-program/evidence/pg1c-003-readonly.sql` pós-migrate.

## Validação dev

```bash
cd backend && npm run test -- --testPathPattern=pg5-property-membership-sql
npm run lint
npm run test
npm run build
```

## Risco

Rotas `/api` que dependiam de `propertyId=1` anônimo podem exigir header explícito ou autenticação + membership; CRM já usa bind explícito (C-mut C1).