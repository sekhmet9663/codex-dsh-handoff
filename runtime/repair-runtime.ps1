# Repair the stable Node runtime used by Codex++ extension backends.
#
# Codex App ships Node inside a versioned folder whose hash changes on update.
# A stale CODEX_PLUS_NODE pointing at the old folder makes Node-based user
# extensions fail with a "Node runtime not found" error. This script keeps a stable copy
# under %APPDATA%\Codex++\runtime\node.exe, which survives Codex App and
# Codex++ upgrades, and points CODEX_PLUS_NODE at it.
$ErrorActionPreference = "Stop"
$stableDir = Join-Path $env:APPDATA "Codex++\runtime"
$stable = Join-Path $stableDir "node.exe"
if (-not (Test-Path -LiteralPath $stableDir)) {
  New-Item -ItemType Directory -Path $stableDir -Force | Out-Null
}
if (-not (Test-Path -LiteralPath $stable)) {
  $runtimes = Join-Path $env:LOCALAPPDATA "OpenAI\Codex\runtimes\cua_node"
  $candidate = Get-ChildItem -LiteralPath $runtimes -Directory -ErrorAction SilentlyContinue |
    ForEach-Object { Join-Path $_.FullName "bin\node.exe" } |
    Where-Object { Test-Path -LiteralPath $_ } |
    Sort-Object { (Get-Item -LiteralPath $_).LastWriteTime } -Descending |
    Select-Object -First 1
  if (-not $candidate) {
    throw "No Codex App Node runtime found under $runtimes. Install/repair Codex App first."
  }
  Copy-Item -LiteralPath $candidate -Destination $stable -Force
  Write-Output "Copied Node from $candidate"
}
[Environment]::SetEnvironmentVariable("CODEX_PLUS_NODE", $stable, "User")
Write-Output "CODEX_PLUS_NODE=$stable"
& $stable --version
Write-Output "Done. If Codex++ is already running, restart it so extension backends inherit the new path."
