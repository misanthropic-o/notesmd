<#
  stop.ps1 — остановить веб-приложение notes.md.

  Запуск:
    powershell -ExecutionPolicy Bypass -File .\stop.ps1

  Параметры:
    -RemoveData   удалить том PostgreSQL (данные будут потеряны, при
                  следующем старте БД пересоздастся и заново применит сид)
    -KeepDb       не трогать контейнер PostgreSQL (оставить БД запущенной)
#>
param(
  [switch]$RemoveData,
  [switch]$KeepDb
)

$Root         = $PSScriptRoot
$Project      = "notesmd"
$BackendPort  = 8080
$FrontendPort = 3000
$RunDir       = Join-Path $Root ".run"

function Find-Exe([string]$name, [string[]]$fallbacks) {
  $c = Get-Command $name -ErrorAction SilentlyContinue
  if ($c) { return $c.Source }
  foreach ($p in $fallbacks) { if (Test-Path $p) { return $p } }
  return $null
}

# Убить дерево процессов по сохранённому PID (родитель + дети: go→бинарь, npm→node).
function Stop-Pidfile([string]$file) {
  if (Test-Path $file) {
    $procId = (Get-Content $file -ErrorAction SilentlyContinue | Select-Object -First 1)
    if ($procId) {
      & taskkill /PID $procId /T /F *> $null
      if ($?) { Write-Host "  остановлен процесс $procId (и дочерние)" -ForegroundColor Green }
    }
    Remove-Item $file -Force -ErrorAction SilentlyContinue
  }
}

# Подстраховка: убить того, кто слушает порт.
function Stop-Port([int]$port) {
  $pids = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
          Select-Object -ExpandProperty OwningProcess -Unique
  foreach ($procId in $pids) {
    try { Stop-Process -Id $procId -Force -ErrorAction Stop; Write-Host "  освобождён порт $port (PID $procId)" -ForegroundColor Green } catch {}
  }
}

Write-Host "== notes.md :: остановка ==" -ForegroundColor Cyan

# --- фронтенд + бэкенд ---------------------------------------------------
Stop-Pidfile (Join-Path $RunDir "frontend.pid")
Stop-Pidfile (Join-Path $RunDir "backend.pid")
Stop-Port $FrontendPort
Stop-Port $BackendPort

# --- PostgreSQL ----------------------------------------------------------
if (-not $KeepDb) {
  $docker = Find-Exe "docker" @("C:\Program Files\Docker\Docker\resources\bin\docker.exe")
  if ($docker) {
    & $docker info *> $null
    if ($?) {
      Push-Location $Root
      if ($RemoveData) {
        Write-Host "PostgreSQL: down -v (с удалением данных)..." -ForegroundColor Yellow
        & $docker compose -p $Project down -v | Out-Null
      } else {
        Write-Host "PostgreSQL: down (данные сохранены)..." -ForegroundColor Green
        & $docker compose -p $Project down | Out-Null
      }
      Pop-Location
    } else {
      Write-Host "  Docker engine не запущен — пропускаем остановку БД." -ForegroundColor Yellow
    }
  }
} else {
  Write-Host "  -KeepDb: контейнер PostgreSQL оставлен запущенным." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "== Остановлено ==" -ForegroundColor Cyan
