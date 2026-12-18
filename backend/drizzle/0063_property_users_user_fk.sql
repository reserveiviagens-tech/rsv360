-- D1 — property_users.user_id FK (versioned). Boot no longer owns this DDL.
-- Does NOT create/alter drizzle `properties` (0000 schema is a different table).
-- Does NOT delete orphan rows. Migration fails closed if orphans exist.
--
-- Rollback sketch (manual / human review):
--   ALTER TABLE IF EXISTS property_users DROP CONSTRAINT IF EXISTS property_users_user_id_fkey;
-- Do NOT drop property_users.

CREATE TABLE IF NOT EXISTS property_users (
  id serial PRIMARY KEY,
  property_id integer,
  user_id integer NOT NULL,
  role varchar(30) DEFAULT 'staff',
  permissions text DEFAULT '[]',
  invited_by integer,
  invited_at timestamp,
  accepted_at timestamp,
  is_active boolean DEFAULT true,
  created_at timestamp DEFAULT now(),
  updated_at timestamp DEFAULT now(),
  UNIQUE (property_id, user_id)
);
--> statement-breakpoint
ALTER TABLE IF EXISTS property_users ADD COLUMN IF NOT EXISTS property_id integer;
--> statement-breakpoint
ALTER TABLE IF EXISTS property_users ADD COLUMN IF NOT EXISTS user_id integer;
--> statement-breakpoint
ALTER TABLE IF EXISTS property_users ADD COLUMN IF NOT EXISTS role varchar(30) DEFAULT 'staff';
--> statement-breakpoint
ALTER TABLE IF EXISTS property_users ADD COLUMN IF NOT EXISTS permissions text DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE IF EXISTS property_users ADD COLUMN IF NOT EXISTS invited_by integer;
--> statement-breakpoint
ALTER TABLE IF EXISTS property_users ADD COLUMN IF NOT EXISTS invited_at timestamp;
--> statement-breakpoint
ALTER TABLE IF EXISTS property_users ADD COLUMN IF NOT EXISTS accepted_at timestamp;
--> statement-breakpoint
ALTER TABLE IF EXISTS property_users ADD COLUMN IF NOT EXISTS is_active boolean DEFAULT true;
--> statement-breakpoint
ALTER TABLE IF EXISTS property_users ADD COLUMN IF NOT EXISTS created_at timestamp DEFAULT now();
--> statement-breakpoint
ALTER TABLE IF EXISTS property_users ADD COLUMN IF NOT EXISTS updated_at timestamp DEFAULT now();
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM property_users pu
    WHERE pu.user_id IS NULL
       OR NOT EXISTS (SELECT 1 FROM users u WHERE u.id = pu.user_id)
  ) THEN
    RAISE EXCEPTION 'D1: property_users.user_id orphans exist; refuse FK';
  END IF;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'property_users_user_id_fkey'
  ) THEN
    ALTER TABLE property_users
      ADD CONSTRAINT property_users_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT;
  END IF;
END $$;
