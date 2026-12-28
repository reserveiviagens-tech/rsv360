-- PG5 harness fault injection (disposable DB only). P04 v2 T1/T6.

CREATE TABLE IF NOT EXISTS pg5_harness_audit (
  id serial PRIMARY KEY,
  event text NOT NULL,
  user_id integer,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS password_changed_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_epoch integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION pg5_harness_fail_users_pw_update() RETURNS trigger AS $$
BEGIN
  IF current_setting('pg5.harness.fail_users_pw', true) = '1' THEN
    RAISE EXCEPTION 'PG5 harness injected users password failure' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS pg5_fail_users_pw ON users;
CREATE TRIGGER pg5_fail_users_pw
  BEFORE UPDATE OF password_hash, password ON users
  FOR EACH ROW
  WHEN (
    OLD.password_hash IS DISTINCT FROM NEW.password_hash
    OR OLD.password IS DISTINCT FROM NEW.password
  )
  EXECUTE FUNCTION pg5_harness_fail_users_pw_update();

CREATE TABLE IF NOT EXISTS pg5_harness_stmt_counters (
  name text PRIMARY KEY,
  hit integer DEFAULT 0
);

INSERT INTO pg5_harness_stmt_counters (name, hit) VALUES ('challenges', 0)
ON CONFLICT (name) DO NOTHING;

CREATE OR REPLACE FUNCTION pg5_harness_fail_challenges_update() RETURNS trigger AS $$
DECLARE n int;
  c int;
BEGIN
  IF current_setting('pg5.harness.fail_challenges_nth', true) <> '' THEN
    n := current_setting('pg5.harness.fail_challenges_nth', true)::int;
    UPDATE pg5_harness_stmt_counters SET hit = hit + 1 WHERE name = 'challenges' RETURNING hit INTO c;
    IF c >= n THEN
      RAISE EXCEPTION 'PG5 harness injected challenges failure' USING ERRCODE = 'P0001';
    END IF;
  ELSIF current_setting('pg5.harness.fail_challenges', true) = '1' THEN
    RAISE EXCEPTION 'PG5 harness injected challenges failure' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS pg5_fail_challenges ON login_2fa_challenges;
CREATE TRIGGER pg5_fail_challenges
  BEFORE UPDATE ON login_2fa_challenges
  FOR EACH ROW
  EXECUTE FUNCTION pg5_harness_fail_challenges_update();

CREATE OR REPLACE FUNCTION pg5_harness_fail_refresh_revoke() RETURNS trigger AS $$
BEGIN
  IF current_setting('pg5.harness.fail_refresh_revoke', true) = '1' THEN
    RAISE EXCEPTION 'PG5 harness injected refresh revoke failure' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS pg5_fail_refresh ON refresh_tokens;
CREATE TRIGGER pg5_fail_refresh
  BEFORE UPDATE OF revoked_at ON refresh_tokens
  FOR EACH ROW
  EXECUTE FUNCTION pg5_harness_fail_refresh_revoke();

CREATE OR REPLACE FUNCTION pg5_harness_fail_token_consume() RETURNS trigger AS $$
BEGIN
  IF current_setting('pg5.harness.fail_token_consume', true) = '1' THEN
    RAISE EXCEPTION 'PG5 harness injected token consume failure' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS pg5_fail_token ON password_reset_tokens;
CREATE TRIGGER pg5_fail_token
  BEFORE UPDATE OF used_at ON password_reset_tokens
  FOR EACH ROW
  EXECUTE FUNCTION pg5_harness_fail_token_consume();

CREATE OR REPLACE FUNCTION pg5_harness_fail_audit_insert() RETURNS trigger AS $$
BEGIN
  IF current_setting('pg5.harness.fail_audit', true) = '1' THEN
    RAISE EXCEPTION 'PG5 harness injected audit failure' USING ERRCODE = 'P0001';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS pg5_fail_audit ON pg5_harness_audit;
CREATE TRIGGER pg5_fail_audit
  BEFORE INSERT ON pg5_harness_audit
  FOR EACH ROW
  EXECUTE FUNCTION pg5_harness_fail_audit_insert();

CREATE OR REPLACE FUNCTION pg5_harness_fail_password_audit_insert() RETURNS trigger AS $$
BEGIN
  IF current_setting('pg5.harness.fail_password_audit', true) = '1' THEN
    RAISE EXCEPTION 'PG5 harness injected password_audit failure' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS pg5_fail_password_audit ON password_audit;
CREATE TRIGGER pg5_fail_password_audit
  BEFORE INSERT ON password_audit
  FOR EACH ROW
  EXECUTE FUNCTION pg5_harness_fail_password_audit_insert();

CREATE OR REPLACE FUNCTION pg5_harness_reset_counters() RETURNS void AS $$
BEGIN
  UPDATE pg5_harness_stmt_counters SET hit = 0 WHERE name = 'challenges';
END;
$$ LANGUAGE plpgsql;