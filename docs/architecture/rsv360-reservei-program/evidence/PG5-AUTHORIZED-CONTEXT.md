# PG-5-authorized-context + enterprise_users — evidence

## Escopo

- **ADR-004:** `resolveAuthorizedContext` + `createBindAuthorizedContextMiddleware` (pós-JWT); headers são hints validados em SQL.
- **ADR-002:** `enterprise_users` leitura no `PropertyRepository`; `validateUserAccess` aceita membership enterprise na property (`enterprise_id`).
- **Remoções:** stub `propertyId=1` em `backend/app.js`; `x-user-id` no tenant global; default `ent_1` em `enterprise-context` quando `MULTI_PROPERTY_USE_DB=true`.
- **CRM:** bind autorizado após JWT; rotas `/guests` exigem property explícita + membership.

## Validação

```bash
cd backend && npm run test -- --testPathPattern=pg5-authorized-context-enterprise
npm run test -- --testPathPattern=pg5-property-membership-sql
```

## Risco

CRM loyalty/campaigns sem `x-property-id` seguem sem `propertyId` no contexto (fail-closed só em `/guests`). Rotas legadas `/api/v1` ainda podem usar string `ent_1` no JWT até fatia de auth unificada.