# CI em PRs para `develop`

**Problema:** PRs com base `develop` (ex. fatias de produto) só disparavam workflows de segurança; `monorepo-build`, `frontend-typecheck` e `route-smoke` ficavam restritos a PRs → `main`.

**Correção:** `.github/workflows/ci.yml` e `route-smoke.yml` — `pull_request.branches` inclui `develop`.

**Rollback:** reverter o commit; nenhuma migration ou alteração de runtime.