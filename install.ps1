[CmdletBinding()]
param(
    [switch]$WithAgentInstructions,
    [switch]$WithDshTasks,
    [switch]$SkipRuntime,
    [string]$ExtensionRoot = "",
    [string]$BackupRoot = "",
    [string]$CodexHome = "",
    [string]$DshHome = "",
    [string]$DshProfile = "desktop",
    [string]$DshCli = ""
)

$ErrorActionPreference = "Stop"
$projectRoot = $PSScriptRoot
if (-not $ExtensionRoot) { $ExtensionRoot = Join-Path $env:APPDATA "Codex++\user_scripts" }
if (-not $BackupRoot) { $BackupRoot = Join-Path $env:APPDATA "Codex++\backups" }
if (-not $CodexHome) { $CodexHome = Join-Path $env:USERPROFILE ".codex" }
if (-not $DshHome) { $DshHome = Join-Path $env:USERPROFILE ".dsh" }
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"

function Backup-Existing {
    param([string]$Path, [string]$Label)
    if (-not (Test-Path -LiteralPath $Path)) { return }
    New-Item -ItemType Directory -Path $BackupRoot -Force | Out-Null
    $dest = Join-Path $BackupRoot ("$Label-$stamp")
    Copy-Item -LiteralPath $Path -Destination $dest -Recurse -Force
    Write-Host "  backup: $Path -> $dest"
}

function Write-Utf8NoBom {
    param([string]$Path, [string]$Text)
    $parent = Split-Path -Parent $Path
    if ($parent -and -not (Test-Path -LiteralPath $parent)) {
        New-Item -ItemType Directory -Path $parent -Force | Out-Null
    }
    [System.IO.File]::WriteAllText($Path, $Text, (New-Object System.Text.UTF8Encoding($false)))
}

Write-Host ""
Write-Host "Codex <-> DSH handoff installer"
Write-Host "Project: $projectRoot"
Write-Host ""

# 1. Core Codex++ user script
$extSrc = Join-Path $projectRoot "extension\dsh-handoff"
$extDest = Join-Path $ExtensionRoot "dsh-handoff"
if (-not (Test-Path -LiteralPath (Join-Path $extSrc "codexpp.json"))) {
    throw "Extension source not found: $extSrc"
}
Write-Host "[1/4] Installing Codex++ extension..."
if (Test-Path -LiteralPath $extDest) {
    Backup-Existing -Path $extDest -Label "dsh-handoff"
} else {
    New-Item -ItemType Directory -Path $extDest -Force | Out-Null
}
Copy-Item -Path (Join-Path $extSrc "*") -Destination $extDest -Recurse -Force
Write-Host "  installed: $extDest"

# 2. Stable Node runtime used by Codex++ extension backends
if (-not $SkipRuntime) {
    Write-Host "[2/4] Ensuring stable Node runtime for Codex++ extension backends..."
    $runtimeDir = Join-Path $env:APPDATA "Codex++\runtime"
    New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null
    $repair = Join-Path $runtimeDir "repair-runtime.ps1"
    Copy-Item -LiteralPath (Join-Path $projectRoot "runtime\repair-runtime.ps1") -Destination $repair -Force
    try {
        & $repair | Out-Host
    } catch {
        Write-Warning "Could not prepare the stable Node runtime automatically: $($_.Exception.Message)"
        Write-Warning "Install/repair Codex App first, then run: powershell -ExecutionPolicy Bypass -File `"$repair`""
    }
} else {
    Write-Host "[2/4] Skipped runtime repair (-SkipRuntime)."
}

# 3. Optional agent instructions
if ($WithAgentInstructions) {
    Write-Host "[3/4] Installing optional Codex agent instructions..."
    $agentsTemplate = Join-Path $projectRoot "optional\agent-instructions\AGENTS.md.template"
    $skillTemplate = Join-Path $projectRoot "optional\agent-instructions\dsh-delegate\SKILL.md.template"
    if (-not (Test-Path -LiteralPath $agentsTemplate) -or -not (Test-Path -LiteralPath $skillTemplate)) {
        throw "Agent instruction templates not found under optional\agent-instructions."
    }
    $agentsText = (Get-Content -LiteralPath $agentsTemplate -Raw -Encoding UTF8).Replace("{{CODEX_HOME}}", $CodexHome).Replace("{{USERPROFILE}}", $env:USERPROFILE)
    $skillText = (Get-Content -LiteralPath $skillTemplate -Raw -Encoding UTF8).Replace("{{CODEX_HOME}}", $CodexHome).Replace("{{USERPROFILE}}", $env:USERPROFILE)
    $agentsPath = Join-Path $CodexHome "AGENTS.md"
    $skillPath = Join-Path $CodexHome "skills\dsh-delegate\SKILL.md"
    Backup-Existing -Path $agentsPath -Label "AGENTS.md"
    Backup-Existing -Path $skillPath -Label "dsh-delegate-SKILL.md"
    Write-Utf8NoBom -Path $agentsPath -Text $agentsText
    Write-Utf8NoBom -Path $skillPath -Text $skillText
    Write-Host "  updated: $agentsPath"
    Write-Host "  updated: $skillPath"
} else {
    Write-Host "[3/4] Agent instructions not changed (use -WithAgentInstructions to install the templates)."
}

# 4. Optional DSH-side task tree plugin
if ($WithDshTasks) {
    Write-Host "[4/4] Installing optional DSH handoff task tree plugin..."
    $helper = Join-Path $projectRoot "scripts\install-dsh-tasks.ps1"
    & $helper -DshHome $DshHome -DshProfile $DshProfile -BackupRoot $BackupRoot -DshCli $DshCli
} else {
    Write-Host "[4/4] DSH task tree not installed (use -WithDshTasks to install the optional plugin)."
}

Write-Host ""
Write-Host "Verifying installation..."
$verify = Join-Path $projectRoot "verify.ps1"
& $verify -ExtensionRoot $ExtensionRoot -CodexHome $CodexHome -DshHome $DshHome
$verifyExit = $LASTEXITCODE
Write-Host ""
Write-Host "Next steps:"
Write-Host "  1. Restart Codex++ (or use its Restart Codex button) so user_scripts reload."
Write-Host "  2. Make sure DSH is running with dsh-as-mcp and Codex has [mcp_servers.dsh] configured."
Write-Host "  3. Open a Codex chat; the handoff bar should appear above the composer."
Write-Host "  4. If the bar says 'DSH handoff offline', open its tooltip and run repair-runtime.ps1 if needed."
if ($verifyExit -ne 0) {
    Write-Host ""
    Write-Warning "Install copied the files, but verify reported missing prerequisites. Fix the items above before using the HUD."
}
Write-Host ""
