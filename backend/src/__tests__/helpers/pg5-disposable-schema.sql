-- Disposable PostgreSQL schema for PG5 password/MFA integration (P04 v2 H3).
-- No FK to users on refresh_tokens (matches lightweight enrollment tests).

CREATE TABLE IF NOT EXISTS users (
  id integer PRIMARY KEY,
  name text,
  email text UNIQUE,
  password text,
  password_hash text,
  role text,
  is_active boolean,
  status text,
  phone text,
  enterprise_id text,
  last_login timestamptz,
  password_changed_at timestamptz,
  auth_epoch integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS password_audit (
  id serial PRIMARY KEY,
  event text NOT NULL,
  user_id integer,
  role text,
  ip_address text,
  surface text,
  detail text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_2fa (
  user_id integer PRIMARY KEY,
  totp_secret_encrypted text,
  enabled_at timestamptz,
  backup_codes_hash jsonb,
  last_totp_step bigint,
  last_totp_used_at timestamptz,
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS login_2fa_challenges (
  id serial PRIMARY KEY,
  temp_token_hash text NOT NULL,
  user_id integer NOT NULL,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id serial PRIMARY KEY,
  user_id integer NOT NULL,
  token_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id serial PRIMARY KEY,
  user_id integer,
  token_hash text,
  token_family text,
  device_info jsonb,
  ip_address text,
  user_agent text,
  expires_at timestamptz,
  revoked_at timestamptz,
  revoked_reason text
);

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  id serial PRIMARY KEY,
  identifier varchar(255) NOT NULL,
  identifier_type varchar(50) NOT NULL,
  action varchar(50) NOT NULL,
  attempt_count integer DEFAULT 1,
  last_attempt_at timestamp DEFAULT CURRENT_TIMESTAMP,
  blocked_until timestamp,
  created_at timestamp DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT unique_rate_limit UNIQUE(identifier, identifier_type, action)
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_identifier ON auth_rate_limits(identifier, identifier_type);

CREATE TABLE IF NOT EXISTS login_attempts (
  id serial PRIMARY KEY,
  email varchar(255),
  ip_address varchar(45),
  user_agent text,
  success boolean DEFAULT false,
  failure_reason varchar(255),
  created_at timestamp DEFAULT CURRENT_TIMESTAMP
);