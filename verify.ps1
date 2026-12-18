[CmdletBinding()]
param(
    [string]$ExtensionRoot = "",
    [string]$CodexHome = "",
    [string]$DshHome = ""
)

$ErrorActionPreference = "Continue"
if (-not $ExtensionRoot) { $ExtensionRoot = Join-Path $env:APPDATA "Codex++\user_scripts" }
if (-not $CodexHome) { $CodexHome = Join-Path $env:USERPROFILE ".codex" }
if (-not $DshHome) { $DshHome = Join-Path $env:USERPROFILE ".dsh" }
$script:Failed = $false

function Check {
    param([bool]$Condition, [string]$Message)
    if ($Condition) {
        Write-Host "  [ok] $Message"
    } else {
        Write-Host "  [!!] $Message"
        $script:Failed = $true
    }
}

Write-Host ""
Write-Host "Codex <-> DSH handoff verification"
Write-Host ""

$ext = Join-Path $ExtensionRoot "dsh-handoff"
Check (Test-Path -LiteralPath (Join-Path $ext "codexpp.json")) "Codex++ extension installed at $ext"
if (Test-Path -LiteralPath (Join-Path $ext "codexpp.json")) {
    try {
        $manifest = Get-Content -LiteralPath (Join-Path $ext "codexpp.json") -Raw -Encoding UTF8 | ConvertFrom-Json
        Check ($manifest.id -eq "dsh-handoff") "Extension id is dsh-handoff (version $($manifest.version))"
    } catch {
        Check $false "Could not parse codexpp.json: $($_.Exception.Message)"
    }
}
Check (Test-Path -LiteralPath (Join-Path $ext "renderer.js")) "HUD renderer present"
Check (Test-Path -LiteralPath (Join-Path $ext "backend\main.mjs")) "Handoff backend present"
Check (Test-Path -LiteralPath (Join-Path $ext "manager.html")) "Manager page present"

$stable = Join-Path $env:APPDATA "Codex++\runtime\node.exe"
$envNode = [Environment]::GetEnvironmentVariable("CODEX_PLUS_NODE", "User")
Check (Test-Path -LiteralPath $stable) "Stable Node runtime exists: $stable"
if ($envNode -eq $stable) {
    Check $true "CODEX_PLUS_NODE points to the stable runtime"
} else {
    Check $false "CODEX_PLUS_NODE should point to $stable (current: $envNode)"
    Write-Host "       Run: powershell -ExecutionPolicy Bypass -File `"$(Join-Path $env:APPDATA 'Codex++\runtime\repair-runtime.ps1')`""
}

$token = Join-Path $DshHome "dsh-as-mcp\token"
Check (Test-Path -LiteralPath $token) "DSH MCP token file exists: $token"
$projcache = Join-Path $DshHome "storages\session_projcache\sessions"
Check (Test-Path -LiteralPath $projcache) "DSH session projection cache exists: $projcache"

$config = Join-Path $CodexHome "config.toml"
$hasMcp = $false
if (Test-Path -LiteralPath $config) {
    $cfgText = Get-Content -LiteralPath $config -Raw -Encoding UTF8
    $hasMcp = $cfgText -match "(?m)^\s*\[mcp_servers\.dsh\]"
}
Check $hasMcp "Codex config has an [mcp_servers.dsh] entry ($config)"
if (-not $hasMcp) {
    Write-Host "       Point Codex's dsh MCP server at http://127.0.0.1:8790/mcp with the token from the DSH token file."
}

Write-Host ""
if ($script:Failed) {
    Write-Host "Result: some checks failed. See the [!!] rows above." -ForegroundColor Yellow
    exit 1
} else {
    Write-Host "Result: all checks passed. Restart Codex++ if you have not done so yet." -ForegroundColor Green
    exit 0
}
