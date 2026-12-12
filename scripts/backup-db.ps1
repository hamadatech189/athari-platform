# Optional logical database backup. Requires installed Supabase CLI, authenticated access,
# Docker if required by CLI, and free space on an external secure drive. Does not restore.
param([Parameter(Mandatory=$true)][string]$Destination,[Parameter(Mandatory=$true)][string]$ProjectRef)
$ErrorActionPreference='Stop'
if ($ProjectRef -notmatch '^[a-z0-9]{20}$') { throw 'Use the exact Supabase project reference (not a password or URL).' }
if (-not (Get-Command supabase -ErrorAction SilentlyContinue)) { throw 'Install the official Supabase CLI first; see docs/owner-guide.txt.' }
$root=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$dest=[IO.Path]::GetFullPath($Destination)
if ($dest.TrimEnd('\') -eq $root.TrimEnd('\') -or $dest.StartsWith($root.TrimEnd('\')+'\',[StringComparison]::OrdinalIgnoreCase)) { throw 'Backup must be outside the repository.' }
if ((Read-Host "Verify this is the intended Supabase project: $ProjectRef. Type BACKUP") -ne 'BACKUP') { throw 'Cancelled.' }
$folder=Join-Path $dest ('athari-db-'+(Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $folder -ErrorAction Stop | Out-Null
function Dump([string]$File,[string[]]$Extra) {
  & supabase db dump --remote $ProjectRef -f (Join-Path $folder $File) @Extra
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path (Join-Path $folder $File)) -or (Get-Item (Join-Path $folder $File)).Length -eq 0) { throw "Backup incomplete: $File. Do not use this folder as a valid backup." }
}
Dump 'roles.sql' @('--role-only')
Dump 'schema.sql' @()
Dump 'data.sql' @('--use-copy','--data-only','-x','storage.buckets_vectors','-x','storage.vector_indexes')
Get-ChildItem -Path $folder -Filter '*.sql' | Get-FileHash -Algorithm SHA256 | Select-Object Hash,Path | Export-Csv -Path (Join-Path $folder 'sha256.csv') -NoTypeInformation
Write-Host "Logical SQL files saved: $folder. Back up media separately and test restoration to a new project."
