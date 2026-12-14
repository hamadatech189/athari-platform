param(
  [string]$OutputDirectory = "backups"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

if ([string]::IsNullOrWhiteSpace($env:SUPABASE_DB_URL)) {
  throw "SUPABASE_DB_URL is not set. Use the direct database connection string from Supabase Settings > Database. Do not paste it into chat or commit it."
}

$pgDump = Get-Command pg_dump -ErrorAction SilentlyContinue
$pgRestore = Get-Command pg_restore -ErrorAction SilentlyContinue
if (-not $pgDump -or -not $pgRestore) {
  throw "PostgreSQL command-line tools are missing. Install pg_dump and pg_restore, then reopen PowerShell."
}

$backupDirectory = Join-Path $root $OutputDirectory
New-Item -ItemType Directory -Force -Path $backupDirectory | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backupPath = Join-Path $backupDirectory "athari-database-$stamp.dump"
$env:PGCONNECT_TIMEOUT = "20"

Write-Output "Creating a database backup. Secret connection details will not be displayed."
& $pgDump.Source --format=custom --no-owner --no-acl --file $backupPath $env:SUPABASE_DB_URL
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $backupPath) -or (Get-Item $backupPath).Length -lt 100) {
  if (Test-Path $backupPath) { Remove-Item -Force $backupPath }
  throw "pg_dump failed or produced an unexpectedly small backup. No backup was accepted."
}

& $pgRestore.Source --list $backupPath | Out-Null
if ($LASTEXITCODE -ne 0) {
  Remove-Item -Force $backupPath
  throw "The backup archive could not be read by pg_restore and was removed."
}

$hash = (Get-FileHash -Path $backupPath -Algorithm SHA256).Hash
Set-Content -Path "$backupPath.sha256" -Value "$hash  $(Split-Path -Leaf $backupPath)" -Encoding ASCII
Write-Output "Backup verified: $backupPath"
Write-Output "SHA-256 checksum saved beside the backup. Keep both files outside the website repository."
Write-Output "Database dump does not include Supabase Storage or Cloudflare R2 object bytes. Back those up separately."
