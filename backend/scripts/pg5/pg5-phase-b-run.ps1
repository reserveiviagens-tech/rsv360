# PG5 — run phase A smoke + phase B failure harness (P06-F).
$ErrorActionPreference = "Stop"
$backend = (Resolve-Path -LiteralPath (Join-Path (Join-Path $PSScriptRoot '..') '..')).Path
Push-Location $backend
try {
  npx jest "src/__tests__/integration/pg5-password-harness-smoke.integration.test.ts" --runInBand --testTimeout=300000
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  npx jest "src/__tests__/integration/pg5-password-harness-failure.integration.test.ts" --runInBand --testTimeout=300000
  exit $LASTEXITCODE
} finally {
  Pop-Location
}