# PG5 — run password harness smoke (P04 v2 H2). Disposable DB via jest test only.
param(
  [string]$Name = "pg5-password-harness-smoke"
)

$ErrorActionPreference = "Stop"
$backend = Join-Path $PSScriptRoot ".." ".."
Push-Location $backend
try {
  npx jest "src/__tests__/integration/pg5-password-harness-smoke.integration.test.ts" `
    --runInBand `
    --testTimeout=120000 `
    --detectOpenHandles `
    -t $Name
  exit $LASTEXITCODE
} finally {
  Pop-Location
}