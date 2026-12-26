# PG-5-customer-relationship — evidence (ADR-003)

## Entrega

- Drizzle `0071_customer_tenant_relationships.sql` — vínculo comercial `customers` ↔ `property_id` + `enterprise_id` coerente (trigger).
- `CustomerRelationshipRepository` — upsert/get/list; **não** usado em authz operacional.

## Ops

Após `0070`: `npm run migrate:preflight` + migrate até journal **71**.

## Rollback

Ver cabeçalho SQL; revisão humana obrigatória.