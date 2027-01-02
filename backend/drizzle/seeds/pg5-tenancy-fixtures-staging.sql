-- PG5 I2 (4W-b) — tenancy fixtures for staging/test only.
-- Idempotent: keyed by metadata->>'pg5_fixture'.
-- No passwords, emails, or user rows in this file.

BEGIN;

INSERT INTO enterprises (
  name,
  legal_name,
  enterprise_type,
  address_city,
  address_state,
  status,
  metadata
)
SELECT
  'PG5-FIXTURE-ENT-A',
  'PG5 Fixture Enterprise A',
  'hotel',
  'Cidade Fixture A',
  'GO',
  'active',
  jsonb_build_object(
    'pg5_fixture', 'ENT-A',
    'pg5_tenancy', true,
    'pg5_slice', 'I2'
  )
WHERE NOT EXISTS (
  SELECT 1 FROM enterprises WHERE metadata->>'pg5_fixture' = 'ENT-A'
);

INSERT INTO enterprises (
  name,
  legal_name,
  enterprise_type,
  address_city,
  address_state,
  status,
  metadata
)
SELECT
  'PG5-FIXTURE-ENT-B',
  'PG5 Fixture Enterprise B',
  'hotel',
  'Cidade Fixture B',
  'GO',
  'active',
  jsonb_build_object(
    'pg5_fixture', 'ENT-B',
    'pg5_tenancy', true,
    'pg5_slice', 'I2'
  )
WHERE NOT EXISTS (
  SELECT 1 FROM enterprises WHERE metadata->>'pg5_fixture' = 'ENT-B'
);

INSERT INTO properties (
  enterprise_id,
  name,
  property_type,
  max_guests,
  status,
  metadata
)
SELECT
  e.id,
  'PG5-FIXTURE-PROP-A1',
  'hotel',
  4,
  'active',
  jsonb_build_object('pg5_fixture', 'PROP-A1', 'pg5_tenancy', true)
FROM enterprises e
WHERE e.metadata->>'pg5_fixture' = 'ENT-A'
  AND NOT EXISTS (
    SELECT 1 FROM properties p WHERE p.metadata->>'pg5_fixture' = 'PROP-A1'
  );

INSERT INTO properties (
  enterprise_id,
  name,
  property_type,
  max_guests,
  status,
  metadata
)
SELECT
  e.id,
  'PG5-FIXTURE-PROP-B1',
  'hotel',
  4,
  'active',
  jsonb_build_object('pg5_fixture', 'PROP-B1', 'pg5_tenancy', true)
FROM enterprises e
WHERE e.metadata->>'pg5_fixture' = 'ENT-B'
  AND NOT EXISTS (
    SELECT 1 FROM properties p WHERE p.metadata->>'pg5_fixture' = 'PROP-B1'
  );

COMMIT;