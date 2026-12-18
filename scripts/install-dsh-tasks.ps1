[CmdletBinding()]
param(
    [string]$DshHome = "",
    [string]$DshProfile = "desktop",
    [string]$BackupRoot = "",
    [string]$DshCli = "",
    [switch]$SkipPackageInstall
)

$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
if (-not $DshHome) { $DshHome = Join-Path $env:USERPROFILE ".dsh" }
if (-not $BackupRoot) { $BackupRoot = Join-Path $env:APPDATA "Codex++\backups" }
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"

$src = Join-Path $projectRoot "optional\dsh-handoff-tasks"
if (-not (Test-Path -LiteralPath (Join-Path $src "package.json"))) {
    throw "Optional DSH plugin source not found: $src"
}
$target = Join-Path $DshHome "handoff-tasks"
Write-Host "  DSH plugin target: $target"
if (Test-Path -LiteralPath $target) {
    New-Item -ItemType Directory -Path $BackupRoot -Force | Out-Null
    $bak = Join-Path $BackupRoot "dsh-handoff-tasks-$stamp"
    Copy-Item -LiteralPath $target -Destination $bak -Recurse -Force
    Write-Host "  backup: $bak"
} else {
    New-Item -ItemType Directory -Path $target -Force | Out-Null
}
Copy-Item -Path (Join-Path $src "*") -Destination $target -Recurse -Force

$profileDir = Join-Path $DshHome "profiles\$DshProfile"
$pkgPath = Join-Path $profileDir "package.json"
if (-not (Test-Path -LiteralPath $pkgPath)) {
    throw "DSH profile package.json not found: $pkgPath. Pass the right -DshProfile (for example desktop)."
}
New-Item -ItemType Directory -Path $BackupRoot -Force | Out-Null
$pkgBackup = Join-Path $BackupRoot "dsh-profile-$DshProfile-package.json-$stamp"
Copy-Item -LiteralPath $pkgPath -Destination $pkgBackup -Force
Write-Host "  backup: $pkgBackup"

$pkg = Get-Content -LiteralPath $pkgPath -Raw -Encoding UTF8 | ConvertFrom-Json
$deps = $pkg.dependencies
if ($null -eq $deps) {
    $deps = New-Object PSObject
    $pkg | Add-Member -NotePropertyName "dependencies" -NotePropertyValue $deps -Force
}
$link = "link:" + ($target -replace "\\", "/")
if ($deps.PSObject.Properties.Name -contains "@local/dsh-handoff-tasks") {
    $deps.'@local/dsh-handoff-tasks' = $link
} else {
    $deps | Add-Member -NotePropertyName "@local/dsh-handoff-tasks" -NotePropertyValue $link
}
if ($null -eq $pkg.dsh -or $null -eq $pkg.dsh.profile -or $null -eq $pkg.dsh.profile.bundles) {
    throw "Unexpected DSH profile package.json shape: dsh.profile.bundles is missing."
}
$bundles = @($pkg.dsh.profile.bundles)
if ($bundles -notcontains "@local/dsh-handoff-tasks") {
    $bundles += "@local/dsh-handoff-tasks"
    $pkg.dsh.profile.bundles = $bundles
}
$json = ($pkg | ConvertTo-Json -Depth 30) + "`n"
[System.IO.File]::WriteAllText($pkgPath, $json, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "  registered @local/dsh-handoff-tasks in $pkgPath"

if ($SkipPackageInstall) {
    Write-Host "  skipped pnpm install (-SkipPackageInstall)"
    return
}

$cli = $DshCli
if (-not $cli) {
    $cmd = Get-Command dsh.cmd, dsh.exe, dsh -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($cmd) { $cli = $cmd.Source }
}
if (-not $cli) {
    $candidates = @(
        (Join-Path $env:ProgramFiles "DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd"),
        (Join-Path ${env:ProgramFiles(x86)} "DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd"),
        (Join-Path $env:LOCALAPPDATA "Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd"),
        "E:\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd"
    )
    foreach ($candidate in $candidates) {
        if ($candidate -and (Test-Path -LiteralPath $candidate)) { $cli = $candidate; break }
    }
}
if ($cli -and (Test-Path -LiteralPath $cli)) {
    Write-Host "  running: $cli plugin --profile $DshProfile install"
    & $cli plugin --profile $DshProfile install
    if ($LASTEXITCODE -ne 0) {
        throw "DSH plugin install failed with exit code $LASTEXITCODE. Run manually: dsh plugin --profile $DshProfile install"
    }
    Write-Host "  DSH plugin install finished; restart DSH Desktop to load the handoff task tree."
} else {
    Write-Warning "DSH CLI not found automatically. Run this once from the DSH install directory, then restart DSH:"
    Write-Host "    dsh plugin --profile $DshProfile install"
}
