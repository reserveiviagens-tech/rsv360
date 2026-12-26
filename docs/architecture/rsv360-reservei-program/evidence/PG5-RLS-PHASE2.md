# PG-5 RLS phase 2 (prep)

## Estado

- Migration `0072_rls_phase2_prep.sql`: **RLS habilitado** em `enterprise_users`, `property_users`, `customer_tenant_relationships`.
- Políticas **phase-2a permissivas** (`USING (true)`) — não substituem authz no app; fase **2b** (ata) troca por policies com `rsv360.rls_enforce` + membership de sessão.

## Ops

Migrate journal **72** após **71**. Monitorar latência/erros em S antes de L.

## Fora de escopo (2b)

Policies restritivas por `property_id` / `user_id` de sessão; ativar só com runbook e flag explícita do owner.