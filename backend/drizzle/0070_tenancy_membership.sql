-- PG-5-tenancy-ddl — membership tables (ADR-002), versioned in Drizzle.
-- Not a copy of orphan local enterprise_users (PG3-P04): uses revoked_at/revoked_by, not decided_by.
--
-- Rollback (manual, human review):
--   DROP TABLE IF EXISTS property_users;
--   DROP TABLE IF EXISTS enterprise_users;
--   ALTER TABLE properties DROP CONSTRAINT IF EXISTS properties_enterprise_id_fkey;

--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'enterprise_users'
      AND column_name = 'decided_by'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'enterprise_users'
      AND column_name = 'revoked_at'
  ) THEN
    RAISE EXCEPTION 'PG3-P04: orphan enterprise_users detected; drop or rename before 0070_tenancy_membership';
  END IF;
END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "enterprise_users" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"enterprise_id" integer NOT NULL,
	"role" varchar(32) NOT NULL,
	"status" varchar(32) DEFAULT 'active' NOT NULL,
	"invited_by" integer,
	"revoked_at" timestamp with time zone,
	"revoked_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "enterprise_users_role_check" CHECK (role IN ('owner', 'admin', 'manager', 'viewer')),
	CONSTRAINT "enterprise_users_status_check" CHECK (status IN ('active', 'inactive', 'suspended', 'revoked')),
	CONSTRAINT "enterprise_users_user_enterprise_unique" UNIQUE ("user_id", "enterprise_id")
);
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'enterprise_users_user_id_fkey'
  ) THEN
    ALTER TABLE "enterprise_users"
      ADD CONSTRAINT "enterprise_users_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'enterprise_users_enterprise_id_fkey'
  ) THEN
    ALTER TABLE "enterprise_users"
      ADD CONSTRAINT "enterprise_users_enterprise_id_fkey"
      FOREIGN KEY ("enterprise_id") REFERENCES "enterprises"("id") ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'enterprise_users_invited_by_fkey'
  ) THEN
    ALTER TABLE "enterprise_users"
      ADD CONSTRAINT "enterprise_users_invited_by_fkey"
      FOREIGN KEY ("invited_by") REFERENCES "users"("id") ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'enterprise_users_revoked_by_fkey'
  ) THEN
    ALTER TABLE "enterprise_users"
      ADD CONSTRAINT "enterprise_users_revoked_by_fkey"
      FOREIGN KEY ("revoked_by") REFERENCES "users"("id") ON DELETE SET NULL;
  END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_enterprise_users_user_status"
	ON "enterprise_users" USING btree ("user_id", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_enterprise_users_enterprise_role"
	ON "enterprise_users" USING btree ("enterprise_id", "role");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "property_users" (
	"id" serial PRIMARY KEY NOT NULL,
	"property_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"role" varchar(32) DEFAULT 'staff' NOT NULL,
	"permissions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"invited_by" integer,
	"invited_at" timestamp with time zone,
	"accepted_at" timestamp with time zone,
	"is_active" boolean DEFAULT true NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "property_users_role_check" CHECK (role IN ('owner', 'admin', 'manager', 'staff', 'viewer')),
	CONSTRAINT "property_users_property_user_unique" UNIQUE ("property_id", "user_id")
);
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'property_users_property_id_fkey'
  ) THEN
    ALTER TABLE "property_users"
      ADD CONSTRAINT "property_users_property_id_fkey"
      FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'property_users_user_id_fkey'
  ) THEN
    ALTER TABLE "property_users"
      ADD CONSTRAINT "property_users_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'property_users_invited_by_fkey'
  ) THEN
    ALTER TABLE "property_users"
      ADD CONSTRAINT "property_users_invited_by_fkey"
      FOREIGN KEY ("invited_by") REFERENCES "users"("id") ON DELETE SET NULL;
  END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_property_users_user_active"
	ON "property_users" USING btree ("user_id", "is_active");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_property_users_property_role"
	ON "property_users" USING btree ("property_id", "role");
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'properties_enterprise_id_fkey'
  ) THEN
    ALTER TABLE "properties"
      ADD CONSTRAINT "properties_enterprise_id_fkey"
      FOREIGN KEY ("enterprise_id") REFERENCES "enterprises"("id") ON DELETE RESTRICT;
  END IF;
END $$;