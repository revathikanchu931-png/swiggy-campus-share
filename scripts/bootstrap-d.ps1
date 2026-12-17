$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
if (-not ([System.IO.Path]::GetFullPath($project).StartsWith('D:\', [System.StringComparison]::OrdinalIgnoreCase))) {
  throw 'This project bootstrap is D: only. Place the project under D: and run this script there.'
}
$nodeVersion = '22.24.0'
$pnpmVersion = '9.15.4'
$tools = Join-Path $project '.tools'
$temp = Join-Path $project '.tmp'
$npmCache = Join-Path $project '.npm-cache'
$nodeRoot = Join-Path $tools "node-v$nodeVersion"
$nodeHome = Join-Path $nodeRoot "node-v$nodeVersion-win-x64"
$nodeExe = Join-Path $nodeHome 'node.exe'
$archive = Join-Path $temp "node-v$nodeVersion-win-x64.zip"
New-Item -ItemType Directory -Force -Path $tools, $temp, $npmCache | Out-Null
$env:TEMP = $temp
$env:TMP = $temp
$env:NODE_COMPILE_CACHE = Join-Path $temp 'node-compile-cache'
$env:npm_config_cache = $npmCache
if (-not (Test-Path -LiteralPath $nodeExe)) {
  Invoke-WebRequest -UseBasicParsing -Uri "https://nodejs.org/dist/v$nodeVersion/node-v$nodeVersion-win-x64.zip" -OutFile $archive
  $actualHash = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant()
  $expectedHash = '4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366'
  if ($actualHash -ne $expectedHash) { throw "Node archive SHA-256 mismatch: $actualHash" }
  Expand-Archive -LiteralPath $archive -DestinationPath $nodeRoot -Force
}
if (-not (Test-Path -LiteralPath $nodeExe)) { throw "Node executable missing under D: $nodeExe" }
$actualNode = (& $nodeExe --version).Trim()
if ($actualNode -ne "v$nodeVersion") { throw "Expected Node v$nodeVersion on D:, found $actualNode" }
$pnpmRoot = Join-Path $tools 'pnpm'
$pnpmEntry = Join-Path $pnpmRoot 'node_modules\pnpm\bin\pnpm.cjs'
if (-not (Test-Path -LiteralPath $pnpmEntry)) {
  $npmCli = Join-Path $nodeHome 'node_modules\npm\bin\npm-cli.js'
  & $nodeExe $npmCli install --prefix $pnpmRoot --cache $npmCache --no-audit --no-fund "pnpm@$pnpmVersion"
  if ($LASTEXITCODE -ne 0) { throw "pnpm install failed with exit code $LASTEXITCODE" }
}
$lighthouseRoot = Join-Path $tools 'lighthouse'
$lighthouseCli = Join-Path $lighthouseRoot 'node_modules\lighthouse\cli\index.js'
if (-not (Test-Path -LiteralPath $lighthouseCli)) {
  & $nodeExe $npmCli install --prefix $lighthouseRoot --cache $npmCache --no-audit --no-fund 'lighthouse@13.8.0'
  if ($LASTEXITCODE -ne 0) { throw "Lighthouse install failed with exit code $LASTEXITCODE" }
}$actualPnpm = (& $nodeExe $pnpmEntry --version).Trim()
if ($actualPnpm -ne $pnpmVersion) { throw "Expected pnpm $pnpmVersion under D:, found $actualPnpm" }
Write-Host "Ready on D: Node $actualNode, pnpm $actualPnpm, and Lighthouse 13.8.0. Use .\scripts\pnpm-d.cmd for all project commands."

