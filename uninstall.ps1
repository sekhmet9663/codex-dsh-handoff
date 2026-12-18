[CmdletBinding()]
param(
    [switch]$Yes,
    [string]$ExtensionRoot = "",
    [string]$BackupRoot = ""
)

$ErrorActionPreference = "Stop"
if (-not $ExtensionRoot) { $ExtensionRoot = Join-Path $env:APPDATA "Codex++\user_scripts" }
if (-not $BackupRoot) { $BackupRoot = Join-Path $env:APPDATA "Codex++\backups" }
$dest = Join-Path $ExtensionRoot "dsh-handoff"

if (-not (Test-Path -LiteralPath $dest)) {
    Write-Host "Nothing to remove: $dest does not exist."
    exit 0
}
if (-not $Yes) {
    Write-Host "This will move the installed extension to a backup folder; it will not delete it."
    Write-Host "  from: $dest"
    $answer = Read-Host "Continue? [y/N]"
    if ($answer -notmatch "^(y|yes)$") {
        Write-Host "Cancelled."
        exit 0
    }
}
New-Item -ItemType Directory -Path $BackupRoot -Force | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backup = Join-Path $BackupRoot "dsh-handoff-uninstalled-$stamp"
Move-Item -LiteralPath $dest -Destination $backup
Write-Host "Moved extension to: $backup"
Write-Host "Kept: CODEX_PLUS_NODE, runtime folder, AGENTS/skills, DSH task tree plugin."
Write-Host "Restart Codex++ to finish unloading the extension."
