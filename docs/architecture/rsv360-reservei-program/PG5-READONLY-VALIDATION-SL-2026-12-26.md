# PG-5 — Roteiro de validação read-only Local × Staging

Data de referência: 26/12/2026  
Escopo: coleta read-only em L (Local) e S (Staging).  
Saída: dois TSVs mascarados, sem dados pessoais ou segredos.

## 1. Guardrails

- Usar conexão existente para o alvo correto; não imprimir DSN, hostname privado, usuário ou segredo.
- Executar somente consultas de catálogo e SELECT dentro de transação READ ONLY.
- Confirmar `transaction_read_only = on`; se não estiver `on`, parar.
- Não executar migrate, migrate:preflight, deploy, DDL, DML, seed, backfill, upsert, smoke de escrita ou teste que escreva no banco.
- Não alterar `MULTI_PROPERTY_USE_DB`, .env, compose, secrets, flags ou serviços.
- Não exportar nomes, e-mails, telefones, CPF, tokens, endereços, payloads ou linhas individuais.
- Se o alvo não puder ser identificado com segurança, interromper.
- Se uma tabela não existir, registrar ABSENT e pular consultas que a referenciam.

## 2. Transação e identificação

Executar separadamente em L e S:

```sql
BEGIN TRANSACTION READ ONLY;

SELECT 'META' AS section,
       current_setting('server_version') AS pg_version,
       current_setting('transaction_read_only') AS read_only;

SELECT 'TABLE' AS section, t.table_name,
       CASE WHEN to_regclass('public.' || quote_ident(t.table_name)) IS NULL
            THEN 'ABSENT' ELSE 'PRESENT' END AS state
FROM (VALUES ('enterprises'),('properties'),('users'),('customers'),
             ('enterprise_users'),('property_users'),
             ('customer_tenant_relationships')) AS t(table_name)
ORDER BY t.table_name;

SELECT 'TRACKING' AS section,
       CASE WHEN to_regclass('drizzle.__drizzle_migrations') IS NULL
            THEN 'ABSENT' ELSE 'PRESENT' END AS state;

SELECT 'TRACKING_COLUMN' AS section, column_name, data_type
FROM information_schema.columns
WHERE table_schema='drizzle' AND table_name='__drizzle_migrations'
ORDER BY ordinal_position;
```

Se read_only não for `on`, interromper sem executar as consultas restantes.

## 3. Tracking das migrations 0070–0072

Somente se a tabela existir e sua estrutura confirmar a coluna `created_at` bigint:

```sql
SELECT 'DRIZZLE_TAG' AS section, expected.tag,
       CASE WHEN EXISTS (
         SELECT 1 FROM drizzle.__drizzle_migrations m
         WHERE m.created_at = expected.created_at_ms
       ) THEN 'RECORDED' ELSE 'NOT_RECORDED' END AS state
FROM (VALUES
 ('0070_tenancy_membership',1788578000000::bigint),
 ('0071_customer_tenant_relationships',1788579000000::bigint),
 ('0072_rls_phase2_prep',1788580000000::bigint)
) AS expected(tag,created_at_ms)
ORDER BY expected.created_at_ms;

SELECT 'DRIZZLE_COUNT' AS section, COUNT(*)::text AS value
FROM drizzle.__drizzle_migrations;
```

Os timestamps vêm de `backend/drizzle/meta/_journal.json` no commit PG-5 consolidado. Se a estrutura real diferir, não adaptar por suposição: registrar a diferença e marcar tracking INCONCLUSIVO.

## 4. Contagens agregadas

Executar apenas para cada tabela PRESENTE:

```sql
SELECT 'ROW_COUNT','enterprises',COUNT(*)::text FROM public.enterprises;
SELECT 'ROW_COUNT','properties',COUNT(*)::text FROM public.properties;
SELECT 'ROW_COUNT','users',COUNT(*)::text FROM public.users;
SELECT 'ROW_COUNT','customers',COUNT(*)::text FROM public.customers;
SELECT 'ROW_COUNT','enterprise_users',COUNT(*)::text FROM public.enterprise_users;
SELECT 'ROW_COUNT','property_users',COUNT(*)::text FROM public.property_users;
SELECT 'ROW_COUNT','customer_tenant_relationships',COUNT(*)::text FROM public.customer_tenant_relationships;
```

## 5. Integridade agregada

Executar apenas quando todas as tabelas referenciadas existirem.

```sql
SELECT 'PROPERTY_ENTERPRISE',
 COUNT(*) FILTER (WHERE p.enterprise_id IS NULL)::text AS null_enterprise,
 COUNT(*) FILTER (WHERE p.enterprise_id IS NOT NULL AND e.id IS NULL)::text AS orphan_enterprise
FROM public.properties p LEFT JOIN public.enterprises e ON e.id=p.enterprise_id;

SELECT 'ENTERPRISE_MEMBERSHIP',
 COUNT(*)::text AS total,
 COUNT(*) FILTER (WHERE eu.status='active')::text AS active,
 COUNT(*) FILTER (WHERE eu.status<>'active')::text AS non_active,
 COUNT(*) FILTER (WHERE u.id IS NULL)::text AS orphan_user,
 COUNT(*) FILTER (WHERE e.id IS NULL)::text AS orphan_enterprise
FROM public.enterprise_users eu
LEFT JOIN public.users u ON u.id=eu.user_id
LEFT JOIN public.enterprises e ON e.id=eu.enterprise_id;

SELECT 'PROPERTY_MEMBERSHIP',
 COUNT(*)::text AS total,
 COUNT(*) FILTER (WHERE pu.is_active IS TRUE AND pu.revoked_at IS NULL)::text AS active,
 COUNT(*) FILTER (WHERE pu.is_active IS NOT TRUE OR pu.revoked_at IS NOT NULL)::text AS non_active,
 COUNT(*) FILTER (WHERE u.id IS NULL)::text AS orphan_user,
 COUNT(*) FILTER (WHERE p.id IS NULL)::text AS orphan_property
FROM public.property_users pu
LEFT JOIN public.users u ON u.id=pu.user_id
LEFT JOIN public.properties p ON p.id=pu.property_id;

SELECT 'CUSTOMER_RELATIONSHIP',
 COUNT(*)::text AS total,
 COUNT(*) FILTER (WHERE r.relationship_status='active' AND r.revoked_at IS NULL)::text AS active,
 COUNT(*) FILTER (WHERE r.relationship_status<>'active' OR r.revoked_at IS NOT NULL)::text AS non_active,
 COUNT(*) FILTER (WHERE c.id IS NULL)::text AS orphan_customer,
 COUNT(*) FILTER (WHERE p.id IS NULL)::text AS orphan_property,
 COUNT(*) FILTER (WHERE e.id IS NULL)::text AS orphan_enterprise,
 COUNT(*) FILTER (WHERE p.id IS NOT NULL AND r.enterprise_id IS DISTINCT FROM p.enterprise_id)::text AS enterprise_property_mismatch
FROM public.customer_tenant_relationships r
LEFT JOIN public.customers c ON c.id=r.customer_id
LEFT JOIN public.properties p ON p.id=r.property_id
LEFT JOIN public.enterprises e ON e.id=r.enterprise_id;
```

## 6. Constraints e RLS

```sql
SELECT 'FK', c.relname, con.conname, pg_get_constraintdef(con.oid)
FROM pg_constraint con
JOIN pg_class c ON c.oid=con.conrelid
JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND con.contype='f'
AND c.relname IN ('properties','enterprise_users','property_users','customer_tenant_relationships')
ORDER BY c.relname,con.conname;

SELECT 'UNIQUE', c.relname, con.conname, pg_get_constraintdef(con.oid)
FROM pg_constraint con
JOIN pg_class c ON c.oid=con.conrelid
JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND con.contype='u'
AND c.relname IN ('enterprise_users','property_users','customer_tenant_relationships')
ORDER BY c.relname,con.conname;

SELECT 'RLS_TABLE', c.relname, c.relrowsecurity::text, c.relforcerowsecurity::text
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public'
AND c.relname IN ('enterprise_users','property_users','customer_tenant_relationships')
ORDER BY c.relname;

SELECT 'RLS_POLICY', schemaname,tablename,policyname,permissive,roles,cmd,
       COALESCE(qual,'<NULL>'),COALESCE(with_check,'<NULL>')
FROM pg_policies
WHERE schemaname='public'
AND tablename IN ('enterprise_users','property_users','customer_tenant_relationships')
ORDER BY tablename,policyname;
```

Resultado esperado de 0072: RLS enabled nas três tabelas e policies phase-2a permissivas `true`. Isso não é fase 2b restritiva.

## 7. Encerrar

```sql
COMMIT;
```

Não executar comandos de correção para discrepâncias encontradas.

## 8. TSVs de retorno

Entregar `pg5-validation-L.tsv` e `pg5-validation-S.tsv`, com cabeçalho:

```text
environment	section	object	key	value	note
```

Incluir somente alias L/S, nomes de objetos, estados e números agregados. Não incluir identificadores de usuário/cliente, linhas individuais, dados pessoais, DSNs ou segredos. Para tabela ausente, usar `SKIPPED_TABLE_ABSENT`. Para erro, registrar classe/código PostgreSQL e objeto, sem valores de linha.

Anexar horário com timezone, versão PostgreSQL, commit de referência `1c7e61f5b3c5afc3edca6f18d840eea1f4cfd745` e SHA-256 dos TSVs.

## 9. Critérios de análise

- 0070: tracking registrado, tabelas membership, FKs e unique constraints presentes.
- 0071: tracking registrado, customer_tenant_relationships e constraints/trigger presentes.
- 0072: tracking registrado, RLS habilitado e policies phase-2a permissivas presentes.
- Membership/relationship: avaliar somente agregados e integridade, nunca dados individuais.
- L × S: comparar tracking e DDL relevante; divergência não deve ser tratada como sucesso.

Classificação por ambiente: CONFIRMADO, PARCIAL, NÃO APLICADO, DIVERGENTE ou INCONCLUSIVO. Journal no repo não prova migration aplicada no banco; contagens não provam autorização correta em runtime.

## 10. Bloqueios

Sem migrate/preflight operacional, DDL, DML, seed, backfill, upsert, alteração de configuração, smoke de escrita, produção ou RLS 2b. Esta etapa é exclusivamente coleta read-only em L/S.
