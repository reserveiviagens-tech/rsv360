# PG-5-tenancy-ddl — migration `0070_tenancy_membership`

**Fatia:** PG-5-tenancy-ddl · **ADR-002** membership SQL-first (DDL only; sem wiring de app nesta fatia).

## Objetos

| Objeto | Notas |
|--------|--------|
| `enterprise_users` | Roles `owner|admin|manager|viewer`; status + `revoked_at` / `revoked_by` (≠ órfão L com `decided_by`) |
| `property_users` | Roles operacionais incl. `staff`; `permissions` jsonb; `is_active` + `revoked_at` |
| `properties.enterprise_id` → `enterprises` | FK meta ADR-001 (se ausente) |

## PG3-P04

Se existir `enterprise_users` órfão (coluna `decided_by` sem `revoked_at`), a migration **falha** com mensagem explícita — dropar/renomear no lab antes de apply.

## Apply

```bash
npm run migrate:preflight --workspace=backend
npm run migrate --workspace=backend
```

Staging/local: backup schema antes de apply em DB populado.