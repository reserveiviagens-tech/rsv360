-- PG-5-customer-relationship — ADR-003 commercial link customer ↔ property (not authz).
-- Rollback (manual, human review):
--   DROP TABLE IF EXISTS customer_tenant_relationships;

--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "customer_tenant_relationships" (
	"id" serial PRIMARY KEY NOT NULL,
	"customer_id" integer NOT NULL,
	"property_id" integer NOT NULL,
	"enterprise_id" integer NOT NULL,
	"relationship_status" varchar(32) DEFAULT 'active' NOT NULL,
	"source" varchar(64),
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customer_tenant_relationships_status_check" CHECK (relationship_status IN ('active', 'inactive', 'churned')),
	CONSTRAINT "customer_tenant_relationships_customer_property_unique" UNIQUE ("customer_id", "property_id")
);
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'customer_tenant_relationships_customer_id_fkey'
  ) THEN
    ALTER TABLE "customer_tenant_relationships"
      ADD CONSTRAINT "customer_tenant_relationships_customer_id_fkey"
      FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'customer_tenant_relationships_property_id_fkey'
  ) THEN
    ALTER TABLE "customer_tenant_relationships"
      ADD CONSTRAINT "customer_tenant_relationships_property_id_fkey"
      FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'customer_tenant_relationships_enterprise_id_fkey'
  ) THEN
    ALTER TABLE "customer_tenant_relationships"
      ADD CONSTRAINT "customer_tenant_relationships_enterprise_id_fkey"
      FOREIGN KEY ("enterprise_id") REFERENCES "enterprises"("id") ON DELETE RESTRICT;
  END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_customer_tenant_relationships_property_status"
	ON "customer_tenant_relationships" USING btree ("property_id", "relationship_status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_customer_tenant_relationships_customer"
	ON "customer_tenant_relationships" USING btree ("customer_id");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.sync_customer_tenant_relationship_enterprise()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  prop_enterprise integer;
BEGIN
  SELECT enterprise_id INTO prop_enterprise FROM properties WHERE id = NEW.property_id;
  IF prop_enterprise IS NULL THEN
    RAISE EXCEPTION 'customer_tenant_relationships: property % has no enterprise_id', NEW.property_id;
  END IF;
  IF NEW.enterprise_id IS DISTINCT FROM prop_enterprise THEN
    RAISE EXCEPTION 'customer_tenant_relationships: enterprise_id % must match property enterprise %',
      NEW.enterprise_id, prop_enterprise;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS trg_customer_tenant_relationship_enterprise ON customer_tenant_relationships;
--> statement-breakpoint
CREATE TRIGGER trg_customer_tenant_relationship_enterprise
  BEFORE INSERT OR UPDATE OF property_id, enterprise_id ON customer_tenant_relationships
  FOR EACH ROW EXECUTE FUNCTION public.sync_customer_tenant_relationship_enterprise();