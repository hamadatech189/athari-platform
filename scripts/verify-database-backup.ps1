param(
  [Parameter(Mandatory = $true)]
  [string]$Path
)

$ErrorActionPreference = "Stop"
$pgRestore = Get-Command pg_restore -ErrorAction SilentlyContinue
if (-not $pgRestore) { throw "pg_restore is missing. Install PostgreSQL command-line tools first." }
$resolved = Resolve-Path -LiteralPath $Path -ErrorAction Stop
if ((Get-Item $resolved).Length -lt 1024) { throw "Backup file is unexpectedly small." }
& $pgRestore.Source --list $resolved | Out-Null
if ($LASTEXITCODE -ne 0) { throw "pg_restore could not read this backup." }
$actual = (Get-FileHash -Path $resolved -Algorithm SHA256).Hash
$checksumPath = "$resolved.sha256"
if (Test-Path $checksumPath) {
  $expected = ((Get-Content $checksumPath -Raw).Trim() -split '\s+')[0]
  if ($expected -ne $actual) { throw "SHA-256 mismatch. Do not use this backup for restore." }
}
Write-Output "Backup archive is readable. SHA-256: $actual"
Write-Output "This verifies archive integrity only; a restore test into a separate empty Supabase project is still required."
