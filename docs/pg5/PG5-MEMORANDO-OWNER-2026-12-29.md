# Memorando Owner — PG5 (pós-#686) · 1 página

**Data:** 2026-12-29 (atualizado pós-#688) · **Base `main`:** `4f49092acbce70389743b17d76d48c4306892b30` — `fix(site-publico): PG5 admin auth and MFA enrollment (PR-4) (#688)` incl. PR-5 turismo na stack  
**Este artefato:** registro de governança — **não** autoriza deploy, SCM nem próximas fatias sem ordem explícita.

---

## 1. O que entrou em `main` (#686 + stack)

| Fatia | Conteúdo | Evidência |
|-------|-----------|-----------|
| **PR-1 / P06-A** | Password change/reset transacional, MF-A03 produto | Já em #685; MF-A03 refinado no squash |
| **PR-2 / MFA backend** | Enrollment JWT, limits, `two-factor`, `routes`, `session-bearer`, testes disposable | 14 arquivos no squash (+1849/−181) |
| **Frente 2** | `checkRateLimit` atômico + `pg5-frente2-rate-limit-atomic` | Incorporado via #687 na branch → squash em #686 |
| **MF-A03 / CA-A03** | Change expira reset sem `used_at`; reset com guard `auth_epoch` | `backend-tests` verde (PR + `main`) |

**#687:** MERGED na stack (`b894a395` na história da branch); em `main` o grafo é **um squash** — validar por **diff do commit**, não por ancestralidade Git.

**CI pós-merge (`5b04e61d`):** 8 workflows do push — **todos success** (incl. **Fase 5** ~16 min, **route-smoke** ~35 min). Não equivale a “zero alertas CodeQL abertos” no Security tab.

---

## 2. Matriz de branches / worktrees

| Local | Branch | `HEAD` local | `origin/main` | Nota |
|-------|--------|--------------|---------------|------|
| `Documents\rsv360` | `feat/pacr-d1-d2-d3-architecture` | `ae6c29cb` | `5b04e61d` | WIP D1/PACR — **não** alinhado; não `pull` às cegas |
| `Documents\rsv360-pg5-mfa-scope` | `fix/pg5-pr2-mfa-backend` | `aa8c4f83` | `5b04e61d` | Branch **mergeada**; WIP **site-publico** = candidato PR-4 |
| GitHub | `main` | — | `5b04e61d` | Gate fatia #686 **fechado** (merge + CI push) |

**Regra:** `git fetch` ≠ checkout atualizado. Alinhar worktree só com plano que preserve WIP (branch nova de `origin/main`, sem `reset --hard` sem ordem).

---

## 3. Frentes PG5 — status SCM (2026-12-29 fim de dia)

| ID | Status | PR / nota |
|----|--------|-----------|
| **PR-4** | **em `main`** | #688 merged → `4f49092a` |
| **PR-5** | **em `main`** | incorporado na branch #688 antes do merge |
| **PR-3** | **aberto** | #690 `chore/pg5-password-harness` @ `3f14c3c6` |

### Histórico (PR-3 / PR-4 / PR-5)

Ordem sugerida (fonte: `PG5-P06-A-PROPOSTA-FATIAMENTO-SCM.md`):

| ID | Branch sugerida | Escopo resumido | Depende de | Onde está o WIP hoje |
|----|-----------------|-----------------|------------|----------------------|
| **PR-3** | `chore/pg5-password-harness` | Harness P06-F: `pg5-harness-reference-tx.cjs`, smoke/failure integração, scripts `backend/scripts/pg5/` | Paralelo a PR-1 — **não** bloqueia MFA | Untracked no worktree PG5 |
| **PR-4** | `fix/pg5-site-publico-admin-auth` | Admin login/MFA enroll, session/cookies, rotas `app/api/admin/auth/*`, testes `pg5-admin-*` | **PR-2 em `main`** ✓ | Mod + ?? em worktree PG5 (~35+ paths) |
| **PR-5** | `chore/turismo-server-auth-stubs` | `apps/turismo/server/*` auth stubs | Adiável | 7 arquivos M no worktree PG5 |

```text
main (#685 P06-A) → main (#686 PR-2+Frente2+MF-A03) → PR-4 → (PR-3 ∥) → PR-5
```

**Próximo SCM lógico:** **PR-4** (branch limpa de `5b04e61d`, reaplicar só escopo site-publico). **PR-3** pode ir em paralelo se CI isolado.

---

## 4. P0-1 (ressalva aceita — rate limit / TZ)

**Tema:** registros legados em `auth_rate_limits` com `CURRENT_TIMESTAMP` (TZ sessão) vs leitura/escrita **UTC** na Frente 2.

| Item | Posição |
|------|---------|
| Risco | Transitório — janela de TTL ≤ ~1 h por bucket; **auto-cura** na primeira mutação pós-deploy |
| Mitigação código | **Nenhuma** nesta fatia (aceite Owner Frente 2) |
| Deploy (opcional) | Conferir `SHOW timezone` / TZ do app e do Postgres antes de cutover sensível |

Não reabrir P0-1 no PR-4 salvo incidente de rate limit em produção.

---

## 5. O que PG5 **não** é (ainda)

- Programa **quase fechado:** só **PR-3** (#690) pendente de merge; PR-4/5 em `main`.
- **Sem** autorização de deploy / produção só por CI verde em `main`.
- Worktrees locais **sujos** — não refletem `main` até SCM deliberado.

---

## 6. Autorizações SCM (tokens por fatia)

| Ordem | Texto sugerido |
|-------|----------------|
| PR-4 | `autorizo SCM PR-4` |
| PR-3 | `autorizo SCM PR-3` |
| PR-5 | `autorizo SCM PR-5` |
| Só leitura CI | `autorizo monitor CI main` |

**Proibido (agente):** auto-merge, deploy, alterar `.env`/secrets, `reset --hard` / `clean` sem ordem.

---

*Fim do memorando — revisão humana do Owner.*