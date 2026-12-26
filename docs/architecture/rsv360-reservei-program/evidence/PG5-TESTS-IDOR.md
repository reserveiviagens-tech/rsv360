# PG-5-tests-idor

Matriz automatizada: `backend/src/__tests__/unit/pg5-idor-tenancy-matrix.test.ts`

Cobre:

- IDOR property (`validateUserAccess` cross-property)
- Enterprise membership vs property scope
- `createBindAuthorizedContextMiddleware` cross-property deny
- ADR-003: relationship comercial ≠ authz
- Coerência `enterprise_id` no repository comercial

Regressão PG-5: também rodar `pg5-property-membership-sql`, `pg5-authorized-context-enterprise`.