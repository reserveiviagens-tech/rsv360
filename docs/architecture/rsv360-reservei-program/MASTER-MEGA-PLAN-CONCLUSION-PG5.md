# Master Mega Plan — RSV360 + Reservei Viagens

## Conclusão do PG-5 / Tenancy — do Gate 4 à produção

**Atualizado em:** 2026-12-27  
**Referência Git:** `origin/main` = `3ebf9d339f23ba00d62e9b85bd041234316ddc43`  
**Gate 4:** PENDENTE de decisão formal do Owner  
**Fase 5:** BLOQUEADA

**Objetivo final:** tenancy consistente, autorização SQL-first, isolamento multiempresa, RLS corretamente aplicado, operação recuperável, CI verde, evidências auditáveis e implantação segura.

Este documento consolida o programa descrito em [README.md](README.md) e [10-IMPLEMENTATION-ROADMAP.md](10-IMPLEMENTATION-ROADMAP.md). Os documentos históricos foram preservados. Não havia um arquivo `MASTER-MEGA-PLAN` do programa em `main` antes desta versão.

## 1. O que já foi realizado

Legenda: `[x]` concluído com evidência; `[ ]` pendente, parcial ou bloqueado.

### Programa anterior ao PG-5

- [x] PG-1C encerrado, conforme [marco PG-5](00-GOVERNANCE/rsv360-pg5-gate-marco-2026-12-26.md).
- [x] ADR-001 a ADR-004 ratificados documentalmente.
- [x] PG-3 formalizado documentalmente.
- [x] PG3-P04: origem de `enterprise_users` documentada; tabela legada de L preservada por renomeação, com zero linhas.
- [x] Equalização E3 em staging documentada em [E3-EXECUTION-LOG-2026-12-26.md](evidence/E3-EXECUTION-LOG-2026-12-26.md).
- [ ] PG3-P03: reinventário completo pós-equalização não documentado como encerrado. O baseline da Onda 1 cobre apenas parte desse inventário.
- [ ] Estratégia de branches e WIP: existem outras worktrees; todas foram preservadas.

### Fatias do roadmap original

| Fatia | Estado em 2026-12-27 | Evidência |
|-------|----------------------|-----------|
| 1. PG-5-tracking | [x] Concluída | #671 |
| 2. PG-5-tenancy-ddl | [x] Concluída e aplicada em L/S | #672, #678 |
| 3. PG-5-membership-sql | [x] Código integrado; auditoria ponta a ponta pendente | #673, [PG5-MEMBERSHIP-SQL.md](evidence/PG5-MEMBERSHIP-SQL.md) |
| 4. PG-5-authorized-context | [x] Código integrado; auditoria ponta a ponta pendente | #674, [PG5-AUTHORIZED-CONTEXT.md](evidence/PG5-AUTHORIZED-CONTEXT.md) |
| 5. PG-5-customer-relationship | [x] Concluída e aplicada em L/S | #675, #678 |
| 6. PG-5-rls-phase2 | [ ] Parcial: RLS 2a aplicado; RLS 2b bloqueado | #675, #678 |
| 7. PG-5-tests-idor | [ ] Parcial: testes integrados; cobertura de todos os domínios a auditar | #675, [PG5-TESTS-IDOR.md](evidence/PG5-TESTS-IDOR.md) |

### Operação e recuperação

- [x] Backups completos e de schema de L e S antes das migrations.
- [x] Migrations 0069–0072 em L e 0070–0072 em S, com autorização do Owner.
- [x] Validação pós-ops de L e S — #678.
- [x] Conferência de `qual` e `with_check` das policies RLS 2a e do legado PG3-P04 — #678.
- [x] Listagem e restore dos backups em bancos efêmeros — #679.
- [x] Restore + migrations até 0072 em bancos efêmeros de L e S — #680.
- [x] Verificação estrutural complementar de S após o drill — #680.
- [x] Baseline da Onda 1 — [PG5-MASTER-BASELINE.md](evidence/PG5-MASTER-BASELINE.md).
- [x] Inventário read-only do VPS — [PG5-VPS-READONLY-INVENTORY-2026-12-27.md](evidence/PG5-VPS-READONLY-INVENTORY-2026-12-27.md).
- [ ] Decisão formal do Owner sobre o Gate 4 — [minuta](evidence/PG5-GATE4-OWNER-DECISION-2026-12-27.md).
- [ ] Reconciliação do checkout do VPS.

## 2. Programas

| Programa | Objetivo | Estado | Regra |
|----------|----------|--------|-------|
| PG5-G4 | Formalizar fechamento documental do Gate 4 | PENDENTE | Decisão do Owner |
| PG5-VPS | Reconciliar checkout do VPS | PARCIAL: inventário feito | Execução exige autorização |
| PG5-AUDIT | Auditar bancos L/S e código | PENDENTE | Read-only |
| PG5-SEC | Validar autenticação, membership e isolamento | PARCIAL: código e testes iniciais integrados | Testes controlados |
| PG5-RLS | Evoluir RLS 2a para enforcement 2b | BLOQUEADO em ambientes operacionais | Autorização específica |
| PG5-OPS | Ativar comportamento multi-property | BLOQUEADO | Autorização por ambiente |
| PG5-RELEASE | CI, commits, PRs, merges e release | Contínuo | Merge humano |
| PG5-CLOSE | Documentação, auditoria final e encerramento | PENDENTE | Aprovação final |

## 3. Regras de execução automática

1. Executar as ondas na ordem definida, sem pedir aprovação para cada comando rotineiro.
2. Ao terminar uma etapa, executar seus testes, registrar a evidência, atualizar este documento e o handoff, e avançar automaticamente para a próxima etapa cujos pré-requisitos estejam satisfeitos.
3. Se um teste falhar, investigar a causa, corrigir dentro do escopo e repetir o teste. Não remover nem ignorar testes.
4. Se uma etapa depender de decisão do Owner, registrá-la como bloqueada e continuar somente com tarefas independentes e seguras.
5. Uma fatia corresponde a uma branch isolada e um PR. Após abrir ou atualizar o PR, verificar o CI antes da próxima fatia, conforme [enterprise-ci-slice-gate.mdc](../../../.cursor/rules/enterprise-ci-slice-gate.mdc).
6. Preservar WIP. Não usar reset destrutivo, `git clean`, stash ou checkout forçado. Usar worktrees isoladas criadas a partir de `origin/main`.
7. Não sobrescrever evidências originais. Criar nova versão quando for necessário corrigir uma conclusão.
8. Não publicar secrets, tokens, PII, dumps ou URLs de conexão.
9. Não declarar teste ou CI aprovado sem evidência. Não inferir estrutura do banco apenas pelo sucesso de uma migration.
10. Antes de qualquer restore ou migration, confirmar container, host, porta e banco de destino.

### Autonomia

| Ação | Autonomia |
|------|-----------|
| Inventário, leitura, auditoria read-only | Automática |
| Testes locais e isolados | Automática |
| Documentação e branches isoladas | Automática |
| Commits, push e PRs no escopo aprovado | Automática, após revisar diff, secrets e PII |
| Correção de CI dentro do escopo | Automática |
| Correções de código decorrentes da auditoria | Automática para correções pequenas e comprovadas, em PR separada |
| Merge de qualquer PR | **Humano**, conforme decisão do Owner e regras enterprise |
| Migrations operacionais, autenticação, ACL e pagamentos | Revisão de segurança e aprovação do Owner |
| RLS 2b, flags, deploy, produção, firewall | Autorização específica por ambiente |
| Exclusão de dados, tabelas ou backups | Autorização específica |
| Fechamento formal de gates | Decisão explícita do Owner |
| Alteração de regras enterprise | Proibida sem o token previsto em `AGENTS.md` |

A proposta inicial previa merge automático de documentação e testes. Ela foi corrigida: o Owner escolheu manter todos os merges humanos. A configuração [phase-config.json](../../../.cursor/automations/phase-config.json) permanece inalterada.

## 4. Ondas de execução

### Onda 1 — Consolidar o estado atual

- [x] Inventariar Git, worktrees, WIP, PRs, CI, containers, volumes, backups, flags e migrations.
- [x] Recalcular hashes das evidências #678–#680 e dos backups.
- [x] Inventariar o VPS em modo read-only e classificar divergências como `MATCH`, `EXPECTED_DRIFT`, `UNEXPECTED_DRIFT` ou `INCONCLUSIVE`.
- [x] Preparar a minuta da decisão do Gate 4.
- [ ] Registrar o fechamento do Gate 4 somente após declaração explícita do Owner.

**Teste de saída:** documentos presentes, links válidos, hashes verificados e ausência de secrets ou PII.

### Onda 2 — Auditoria de tenancy e autorização

Modelo esperado:

| Componente | Critério |
|------------|----------|
| Enterprise | Tenant B2B |
| Property | Unidade operacional |
| Enterprise → Property | 1:N |
| `enterprise_users` | Membership da empresa |
| `property_users` | Membership da unidade |
| Customer | Identidade global |
| `customer_tenant_relationships` | Relação comercial |
| `AuthorizedContext` | Contexto autorizado no servidor |

- [ ] Verificar JWT, usuário ativo, membership no PostgreSQL e revogação.
- [ ] Verificar coerência entre `enterprise_id` e Property e validação de `property_id` em cada operação.
- [ ] Verificar que headers são apenas indicações e que não existe fallback `propertyId = 1`.
- [ ] Auditar booking, orders, tickets, payments, customers, CRM, leads, properties, users, relatórios, administração, jobs, workers, webhooks e integrações.
- [ ] Classificar cada área como `SAFE`, `VULNERABLE`, `PARTIAL` ou `NOT_VERIFIED`.
- [ ] Executar testes negativos de IDOR em ambiente isolado.

**Entregável:** `evidence/PG5-TENANCY-SECURITY-AUDIT.md`.  
**Teste de saída:** todos os domínios classificados e achados acompanhados de arquivo e linha.

### Onda 3 — Correções e testes

- [ ] Priorizar achados da Onda 2 por risco.
- [ ] Para cada correção: reproduzir com teste, aplicar patch mínimo, repetir o teste e abrir PR.
- [ ] Complementar testes de isolamento entre duas Enterprises, entre duas Properties da mesma Enterprise, usuário sem membership e membership revogado.

**Teste de saída:** teste de regressão falha antes e passa depois; lint, testes, build e type-check executados ou limitações documentadas; CI do PR verde.

### Onda 4 — RLS 2a para RLS 2b

Estado atual: RLS habilitado nas três tabelas PG-5, com policies permissivas `USING (true) WITH CHECK (true)`.

- [ ] Inventariar todas as tabelas com escopo de tenant e suas operações SELECT, INSERT, UPDATE e DELETE.
- [ ] Mapear contexto SQL, transações, pool de conexões e processos fora do contexto de usuário.
- [ ] Projetar policies restritivas que neguem acesso por padrão.
- [ ] Implementar e testar somente após autorização para desenvolver RLS 2b, em banco efêmero.
- [ ] Testar acesso cruzado entre Enterprises e Properties, revogação, usuário sem membership, jobs, workers e administração.
- [ ] Preparar plano de rollback, PR e evidências.
- [ ] Ativar em staging ou produção somente com autorização específica.

### Onda 5 — Reconciliação operacional do VPS

- [x] Inventário read-only e proposta de reconciliação.
- [ ] Revisar alterações locais do VPS com o Owner.
- [ ] Executar reconciliação somente em janela autorizada, com backup e rollback.
- [ ] Tratar o diretório residual `/tmp/pg5-drill-backend` como limpeza isolada, se autorizado.

### Onda 6 — Ativação multi-property

Antes de ativar `MULTI_PROPERTY_USE_DB=true`, verificar membership SQL-first, `AuthorizedContext`, ausência de fallback, compatibilidade dos serviços, consistência do contexto, testes IDOR, CRM, vendas, pagamentos, workers, integrações e rollback.

| Ambiente | Sequência | Estado |
|----------|-----------|--------|
| Local | Preparar e testar, com autorização própria | [ ] Bloqueado |
| Staging | Janela controlada e smoke, com autorização própria | [ ] Bloqueado |
| Produção | Janela formal, backup e monitoramento, com autorização própria | [ ] Bloqueado |

O sucesso em um ambiente não autoriza o seguinte.

### Onda 7 — Estabilização e encerramento

- [ ] Validar backups, restore e restore + migrate.
- [ ] Validar logs, alertas e monitoramento.
- [ ] Validar Fail2Ban, firewall do iContainer e UFW, em trilha separada de tenancy.
- [ ] Validar erros de autenticação, revogações, integridade Enterprise/Property e ausência de acesso cruzado.
- [ ] Validar procedimentos de rollback.
- [ ] Gerar os relatórios finais.

| Documento final | Conteúdo |
|-----------------|----------|
| `PG5-MASTER-FINAL-REPORT.md` | Resumo integral |
| `PG5-SECURITY-FINAL-AUDIT.md` | Segurança e autorização |
| `PG5-TENANCY-FINAL-VALIDATION.md` | Modelo multiempresa |
| `PG5-RLS-2B-FINAL-REPORT.md` | Enforcement |
| `PG5-OPS-FINAL-REPORT.md` | Operação |
| `PG5-RECOVERY-FINAL-REPORT.md` | Backup e recuperação |
| `PG5-RELEASE-MANIFEST.md` | Commits, PRs e merges |
| `PG5-OWNER-CLOSURE.md` | Decisões e encerramento |

## 5. Ciclo de commits, PRs e CI

1. Criar branch isolada a partir da base adequada.
2. Implementar a fatia autorizada.
3. Executar testes específicos, lint, type-check e build.
4. Revisar o diff e verificar secrets e PII.
5. Criar commit e enviar a branch.
6. Abrir PR descrevendo escopo, riscos e validação.
7. Acompanhar o CI e corrigir falhas dentro do escopo.
8. Revisar comentários e conflitos.
9. Aguardar merge humano e confirmar o SHA de merge.
10. Atualizar este plano e o handoff.

Padrões de commit: `docs(pg5): ...`, `test(tenancy): ...`, `fix(auth): ...`, `feat(tenancy): ...`, `security(rls): ...`, `ops(staging): ...`.

Se o merge humano estiver pendente, uma etapa independente pode ser desenvolvida em worktree separada baseada na branch anterior, desde que o CI da anterior esteja verde e a dependência entre PRs seja registrada.

## 6. Runbook de recuperação

1. Usar `pgvector/pgvector:pg16` ou imagem compatível com a versão de origem.
2. Criar a extensão `vector` no banco efêmero antes do restore.
3. Restaurar somente no container efêmero, após confirmar o destino.
4. Em L, reproduzir a renomeação da tabela legada PG3-P04 apenas no banco efêmero.
5. Aplicar migrations versionadas até 0072, considerando a diferença entre LF e CRLF descrita no baseline.
6. Consultar catálogo, constraints, tracking e policies antes de remover o container.
7. Remover somente os containers e volumes criados para o teste.

## 7. Prompt de execução contínua

```text
Executar docs/architecture/rsv360-reservei-program/MASTER-MEGA-PLAN-CONCLUSION-PG5.md
a partir da primeira etapa não concluída. Confirmar o estado atual de origin/main
e preservar todo o WIP. Para cada etapa, executar, testar, corrigir falhas do escopo,
registrar evidências e avançar automaticamente quando os critérios de saída forem
atendidos. Criar commits e PRs isolados. Não fazer merge. Se houver bloqueio por
decisão do Owner, registrá-lo e seguir com tarefas independentes e seguras.
Não alterar bancos operacionais, flags, RLS operacional, VPS ou produção sem
autorização específica. Não presumir decisões do Owner.
```

Ao final de cada ciclo, informar: o que foi inspecionado, o que foi executado, arquivos alterados, commits, PRs, merges, CI, testes, evidências, riscos, pendências e autorizações necessárias.

## 8. Índice de evidências

- [PG5-MASTER-BASELINE.md](evidence/PG5-MASTER-BASELINE.md)
- [PG5-VPS-READONLY-INVENTORY-2026-12-27.md](evidence/PG5-VPS-READONLY-INVENTORY-2026-12-27.md)
- [PG5-GATE4-OWNER-DECISION-2026-12-27.md](evidence/PG5-GATE4-OWNER-DECISION-2026-12-27.md)
- [PG5-OPS-EXECUTION-LOG-2026-12-27.md](evidence/PG5-OPS-EXECUTION-LOG-2026-12-27.md)
- [PG5-OPS-PROVENANCE-MANIFEST-2026-12-27.md](evidence/PG5-OPS-PROVENANCE-MANIFEST-2026-12-27.md)
- [PG5-GATE4-INDEPENDENT-REVIEW-2026-12-27.md](evidence/PG5-GATE4-INDEPENDENT-REVIEW-2026-12-27.md)
- [PG5-GATE4-INDEPENDENT-REVIEW-2026-12-27-v2.md](evidence/PG5-GATE4-INDEPENDENT-REVIEW-2026-12-27-v2.md)
- [PG5-GATE4-INDEPENDENT-REVIEW-2026-12-27-v3.md](evidence/PG5-GATE4-INDEPENDENT-REVIEW-2026-12-27-v3.md)
- [PG5-GATE4-INDEPENDENT-REVIEW-2026-12-27-v4.md](evidence/PG5-GATE4-INDEPENDENT-REVIEW-2026-12-27-v4.md)
- [PG5-GATE4-RESTORE-EXECUTION-LOG-2026-12-27.md](evidence/PG5-GATE4-RESTORE-EXECUTION-LOG-2026-12-27.md)
- [PG5-GATE4-RESTORE-MIGRATE-DRILL-LOG-2026-12-27.md](evidence/PG5-GATE4-RESTORE-MIGRATE-DRILL-LOG-2026-12-27.md)
- [PG5-VPS-CHECKOUT-RECONCILIATION-PLAN.md](evidence/PG5-VPS-CHECKOUT-RECONCILIATION-PLAN.md)
- [pg5-validation-L.tsv](evidence/pg5-validation-L.tsv) e [pg5-validation-S.tsv](evidence/pg5-validation-S.tsv)
- [pg5-validation-drill-restore-migrate-L.tsv](evidence/pg5-validation-drill-restore-migrate-L.tsv)
- [pg5-validation-drill-restore-migrate-S.tsv](evidence/pg5-validation-drill-restore-migrate-S.tsv)
- [pg5-validation-drill-postcheck-S.tsv](evidence/pg5-validation-drill-postcheck-S.tsv)
