-- PG-5 RLS phase 2 (prep) — enable RLS on tenancy/customer-scope tables with phase-2a permissive policies.
-- Phase 2b (ata): replace with session-scoped policies when rsv360.rls_enforce is production-ready.
-- Rollback (manual): DROP POLICY ...; ALTER TABLE ... DISABLE ROW LEVEL SECURITY;

--> statement-breakpoint
ALTER TABLE IF EXISTS "enterprise_users" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE IF EXISTS "property_users" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE IF EXISTS "customer_tenant_relationships" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'enterprise_users' AND policyname = 'rls_phase2a_enterprise_users_app'
  ) THEN
    CREATE POLICY rls_phase2a_enterprise_users_app ON enterprise_users FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'property_users' AND policyname = 'rls_phase2a_property_users_app'
  ) THEN
    CREATE POLICY rls_phase2a_property_users_app ON property_users FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'customer_tenant_relationships' AND policyname = 'rls_phase2a_customer_tenant_relationships_app'
  ) THEN
    CREATE POLICY rls_phase2a_customer_tenant_relationships_app ON customer_tenant_relationships FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;