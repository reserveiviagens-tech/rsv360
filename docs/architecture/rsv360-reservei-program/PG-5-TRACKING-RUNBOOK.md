# PG-5-tracking — Drizzle baseline e ops

**Fatia:** `PG-5-tracking` · **Escopo:** tracking + pré-flight, sem feature tenancy.

## Pré-requisitos

1. Backup schema (`pg_dump --schema-only`) — ver `evidence/backups/`.
2. Journal do **mesmo commit** que o SQL no host (`backend/drizzle/meta/_journal.json`).
3. `DATABASE_URL` apontando para o ambiente correto (staging/local).

## Comandos (backend workspace)

```bash
npm run migrate:preflight --workspace=backend
npm run migrate --workspace=backend
```

`migrate:preflight` é **read-only** (só `SELECT` em `drizzle.__drizzle_migrations`).

## Staging (VPS)

1. Sincronizar `backend/drizzle/` do repo HEAD para `/opt/rsv360-staging/backend/drizzle/` (deploy path).
2. Dentro do stack: `docker compose -f docker-compose.staging.yml exec -T backend npm run migrate:preflight`
3. Se `pending > 0` e backup OK: `npm run migrate` no mesmo container.
4. Re-inventário read-only: `evidence/pg1c-003-readonly.sql`.

**Não** usar `source .env` interativo no VPS se hooks bloquearem — variáveis já injetadas no compose.

## Baseline DB já populado sem journal

Ver `evidence/E3-BASELINE-REPAIR-PLAN.md` e `docs/dev/D1-DRIZZLE-OPS-RECONCILIATION-PLAN.md`.

## Rollback

- Restaurar dump schema-only + dados (separado) a partir de `evidence/backups/staging-schema-only-*.sql`.
- Não remover linhas de `__drizzle_migrations` manualmente sem plano assinado.