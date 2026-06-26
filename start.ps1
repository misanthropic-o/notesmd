<#
  start.ps1 — поднять веб-приложение notes.md целиком:
    1) PostgreSQL в Docker (с авто-миграциями и сидом)
    2) Go-бэкенд на :8080
    3) Next.js-фронтенд на :3000

  Запуск:
    powershell -ExecutionPolicy Bypass -File .\start.ps1

  Параметры:
    -SkipFrontend   не запускать фронтенд
    -SkipBackend    не запускать бэкенд (и фронтенд завязан на него)
    -Install        принудительно выполнить `npm install`
#>
param(
  [switch]$SkipFrontend,
  [switch]$SkipBackend,
  [switch]$Install
)

# Continue (не Stop): вывод нативных команд (docker/go/npm) в stderr не должен
# прерывать скрипт. Явные `throw` всё равно остановят выполнение.
$ErrorActionPreference = "Continue"
$Root         = $PSScriptRoot
$Project      = "notesmd"          # имя docker-compose проекта (папка кириллическая)
$BackendPort  = 8080
$FrontendPort = 3000
$DbUrl        = "postgres://postgres:postgres@localhost:5432/notesmd?sslmode=disable"
$ApiUrl       = "http://localhost:$BackendPort"

$RunDir = Join-Path $Root ".run"
$LogDir = Join-Path $RunDir "logs"
New-Item -ItemType Directory -Force $LogDir | Out-Null

function Find-Exe([string]$name, [string[]]$fallbacks) {
  $c = Get-Command $name -ErrorAction SilentlyContinue
  if ($c) { return $c.Source }
  foreach ($p in $fallbacks) { if (Test-Path $p) { return $p } }
  return $null
}

function Wait-Url([string]$url, [int]$tries = 40, [int]$delay = 2) {
  for ($i = 0; $i -lt $tries; $i++) {
    try {
      $r = Invoke-WebRequest $url -UseBasicParsing -TimeoutSec 3
      if ($r.StatusCode -ge 200 -and $r.StatusCode -lt 500) { return $true }
    } catch {}
    Start-Sleep -Seconds $delay
  }
  return $false
}

Write-Host "== notes.md :: старт ==" -ForegroundColor Cyan

# --- инструменты ---------------------------------------------------------
$docker = Find-Exe "docker" @("C:\Program Files\Docker\Docker\resources\bin\docker.exe")
$go     = Find-Exe "go"     @("C:\Program Files\Go\bin\go.exe", "$env:LOCALAPPDATA\Programs\Go\bin\go.exe")
$npm    = Find-Exe "npm.cmd" @("C:\Program Files\nodejs\npm.cmd", "$env:APPDATA\npm\npm.cmd")

if (-not $docker) { throw "Docker не найден. Установите Docker Desktop." }
if (-not $SkipBackend  -and -not $go)  { throw "Go не найден. Установите Go 1.22+." }
if (-not $SkipFrontend -and -not $npm) { throw "npm не найден. Установите Node.js 18+." }

# --- 1. Docker engine + PostgreSQL --------------------------------------
& $docker info *> $null
if (-not $?) {
  Write-Host "Docker engine не запущен — стартуем Docker Desktop..." -ForegroundColor Yellow
  $dd = "C:\Program Files\Docker\Docker\Docker Desktop.exe"
  if (Test-Path $dd) { Start-Process $dd }
  for ($i = 0; $i -lt 60; $i++) { & $docker info *> $null; if ($?) { break }; Start-Sleep -Seconds 3 }
  & $docker info *> $null
  if (-not $?) { throw "Docker engine не поднялся." }
}

Write-Host "PostgreSQL: docker compose up..." -ForegroundColor Green
Push-Location $Root
& $docker compose -p $Project up -d | Out-Null
Pop-Location

Write-Host "Ждём готовности БД..." -NoNewline
$healthy = $false
for ($i = 0; $i -lt 30; $i++) {
  $h = (& $docker inspect -f "{{.State.Health.Status}}" "$Project-db" 2>$null)
  if ($h -eq "healthy") { $healthy = $true; break }
  Start-Sleep -Seconds 2; Write-Host "." -NoNewline
}
Write-Host ""
if (-not $healthy) { throw "PostgreSQL не стал healthy." }
Write-Host "  БД готова." -ForegroundColor Green

# --- 2. Бэкенд (Go) ------------------------------------------------------
if (-not $SkipBackend) {
  $env:DATABASE_URL = $DbUrl
  $env:ADDR         = ":$BackendPort"
  $env:CORS_ORIGIN  = "http://localhost:$FrontendPort"

  Write-Host "Бэкенд: go run . (:$BackendPort)..." -ForegroundColor Green
  $p = Start-Process -FilePath $go -ArgumentList "run", "." `
        -WorkingDirectory (Join-Path $Root "backend") `
        -RedirectStandardOutput (Join-Path $LogDir "backend.out.log") `
        -RedirectStandardError  (Join-Path $LogDir "backend.err.log") `
        -WindowStyle Hidden -PassThru
  $p.Id | Out-File -Encoding ascii (Join-Path $RunDir "backend.pid")

  Write-Host "Ждём /api/health..." -NoNewline
  if (Wait-Url "$ApiUrl/api/health") { Write-Host " OK" -ForegroundColor Green }
  else { Write-Host " нет ответа — смотрите .run\logs\backend.err.log" -ForegroundColor Red }
}

# --- 3. Фронтенд (Next.js) ----------------------------------------------
if (-not $SkipFrontend) {
  $fe = Join-Path $Root "frontend"
  if ($Install -or -not (Test-Path (Join-Path $fe "node_modules"))) {
    Write-Host "npm install..." -ForegroundColor Green
    Push-Location $fe; & $npm install --no-audit --no-fund; Pop-Location
  }

  Write-Host "Фронтенд: npm run dev (:$FrontendPort)..." -ForegroundColor Green
  $env:NEXT_TELEMETRY_DISABLED = "1"
  $p = Start-Process -FilePath $npm -ArgumentList "run", "dev" `
        -WorkingDirectory $fe `
        -RedirectStandardOutput (Join-Path $LogDir "frontend.out.log") `
        -RedirectStandardError  (Join-Path $LogDir "frontend.err.log") `
        -WindowStyle Hidden -PassThru
  $p.Id | Out-File -Encoding ascii (Join-Path $RunDir "frontend.pid")

  Write-Host "Ждём http://localhost:$FrontendPort ..." -NoNewline
  if (Wait-Url "http://localhost:$FrontendPort") { Write-Host " OK" -ForegroundColor Green }
  else { Write-Host " нет ответа — смотрите .run\logs\frontend.err.log" -ForegroundColor Red }
}

Write-Host ""
Write-Host "== Готово ==" -ForegroundColor Cyan
Write-Host "  Приложение : http://localhost:$FrontendPort"
Write-Host "  API        : $ApiUrl/api/health"
Write-Host "  Логи       : $LogDir"
Write-Host "  Остановить : powershell -ExecutionPolicy Bypass -File .\stop.ps1"
