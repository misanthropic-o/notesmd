<#
  start-node.ps1 — запуск БЕЗ Go и Docker (для ПК, где есть только Node).
  Поднимает Node-бэкенд (backend-node, порт 8080, хранилище в JSON-файле)
  и фронтенд (Next.js, порт 3000).

  Запуск:  powershell -ExecutionPolicy Bypass -File .\start-node.ps1
  Остановка: powershell -ExecutionPolicy Bypass -File .\stop.ps1 -KeepDb

  Если нет даже Node — можно собрать фронтенд статикой и открыть как есть:
  он сам перейдёт в «локальный режим» (данные в localStorage браузера).
#>
$ErrorActionPreference = "Continue"
$Root         = $PSScriptRoot
$BackendPort  = 8080
$FrontendPort = 3000

$RunDir = Join-Path $Root ".run"; $LogDir = Join-Path $RunDir "logs"
New-Item -ItemType Directory -Force $LogDir | Out-Null

function Find-Exe([string]$name, [string[]]$fallbacks) {
  $c = Get-Command $name -ErrorAction SilentlyContinue
  if ($c) { return $c.Source }
  foreach ($p in $fallbacks) { if (Test-Path $p) { return $p } }
  return $null
}
function Wait-Url([string]$url, [int]$tries = 40) {
  for ($i = 0; $i -lt $tries; $i++) {
    try { $r = Invoke-WebRequest $url -UseBasicParsing -TimeoutSec 3; if ($r.StatusCode -lt 500) { return $true } } catch {}
    Start-Sleep -Seconds 2
  }
  return $false
}

$node = Find-Exe "node"    @("C:\Program Files\nodejs\node.exe")
$npm  = Find-Exe "npm.cmd" @("C:\Program Files\nodejs\npm.cmd")
if (-not $node) { throw "Node.js не найден. Установите Node 18+." }

Write-Host "== notes.md :: запуск без Go/Docker ==" -ForegroundColor Cyan

# --- 1. Node-бэкенд -----------------------------------------------------
$be = Join-Path $Root "backend-node"
if (-not (Test-Path (Join-Path $be "node_modules"))) {
  Write-Host "npm install (backend-node)..." -ForegroundColor Green
  Push-Location $be; & $npm install --no-audit --no-fund; Pop-Location
}
Write-Host "Node-бэкенд: node server.js (:$BackendPort)..." -ForegroundColor Green
$env:PORT = "$BackendPort"
$p = Start-Process -FilePath $node -ArgumentList "server.js" -WorkingDirectory $be `
      -RedirectStandardOutput (Join-Path $LogDir "node-backend.out.log") `
      -RedirectStandardError  (Join-Path $LogDir "node-backend.err.log") `
      -WindowStyle Hidden -PassThru
$p.Id | Out-File -Encoding ascii (Join-Path $RunDir "backend.pid")
if (Wait-Url "http://localhost:$BackendPort/api/health") { Write-Host "  /api/health OK" -ForegroundColor Green }
else { Write-Host "  бэкенд не ответил — см. .run\logs\node-backend.err.log" -ForegroundColor Red }

# --- 2. Фронтенд --------------------------------------------------------
$fe = Join-Path $Root "frontend"
if (-not (Test-Path (Join-Path $fe "node_modules"))) {
  Write-Host "npm install (frontend)..." -ForegroundColor Green
  Push-Location $fe; & $npm install --no-audit --no-fund; Pop-Location
}
Write-Host "Фронтенд: npm run dev (:$FrontendPort)..." -ForegroundColor Green
$env:NEXT_TELEMETRY_DISABLED = "1"
$p = Start-Process -FilePath $npm -ArgumentList "run","dev" -WorkingDirectory $fe `
      -RedirectStandardOutput (Join-Path $LogDir "frontend.out.log") `
      -RedirectStandardError  (Join-Path $LogDir "frontend.err.log") `
      -WindowStyle Hidden -PassThru
$p.Id | Out-File -Encoding ascii (Join-Path $RunDir "frontend.pid")
if (Wait-Url "http://localhost:$FrontendPort") { Write-Host "  фронтенд OK" -ForegroundColor Green }
else { Write-Host "  фронтенд не ответил — см. .run\logs\frontend.err.log" -ForegroundColor Red }

Write-Host ""
Write-Host "== Готово (Node-режим) ==" -ForegroundColor Cyan
Write-Host "  Приложение : http://localhost:$FrontendPort"
Write-Host "  API (Node) : http://localhost:$BackendPort/api/health"
Write-Host "  Остановить : powershell -ExecutionPolicy Bypass -File .\stop.ps1 -KeepDb"
