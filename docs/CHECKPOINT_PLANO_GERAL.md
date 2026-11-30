# 📌 Checkpoint & Subplano de Evolução Total do Sistema RSV360

- **Data do Checkpoint:** 2026-11-29
- **Branch Base:** `develop` (commit `91a91fe3`)
- **Estado do Repositório:** 100% Limpo (working tree clean)
- **Status do Host A (70.38.101.239):** Ativo e respondendo em `https://staging.70.38.101.239.sslip.io`

---

## 🎯 Mapa de Execução por Fases

| Fase | Foco Principal | Itens Chave | Status |
|---|---|---|---|
| **Fase 1** | Backlog de Produto | • Issue #34: Afiliados Referrals & Payouts (API + remoção de ID fixo)<br>• Issue #35: Framer Motion cubic-bezier arrays | 🟡 Pronto para iniciar |
| **Fase 2** | Portal de Parceiros | • Conexão de `apps/turismo/src/pages/partners.tsx` à API de Parceiros & `HotelEngineService` da Onda 5 | ⚪ Aguardando Fase 1 |
| **Fase 3** | Migração de Hotéis | • Migração dos 41 hotéis de `website_content` para `enterprises` via Drizzle/SQL | ⚪ Aguardando Fase 2 |
| **Fase 4** | Automação Comercial | • Webhook MP de propostas -> status `paid` automático + cálculo de comissões | ⚪ Aguardando Fase 3 |
| **Fase 5** | Blindagem & Débitos | • Issue #42: `xlsx` -> `exceljs`<br>• Testes E2E Playwright de Checkout<br>• Issue #43: `tsc --noEmit` estrito | ⚪ Aguardando Fase 4 |

---

## 🔒 Regras de Governança
- 1 Fase / Feature = 1 Branch atômica.
- Testes automatizados Jest com 100% de aprovação antes do PR.
- CI/CD Verde no GitHub Actions (CodeQL, Trivy, Gitleaks, Infra Smoke).
- Merge incremental na `develop` e validação no Host A.
