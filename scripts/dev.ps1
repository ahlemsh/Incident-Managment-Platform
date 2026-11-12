[CmdletBinding()]
param(
    [switch]$CheckOnly
)

$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$LogDirectory = Join-Path $Root ".dev-logs"

function Write-DevLog  { param([string]$M) Write-Host "[dev]  $M" -ForegroundColor Green  }
function Write-DevWarn { param([string]$M) Write-Host "[warn] $M" -ForegroundColor Yellow }
function Write-DevInfo { param([string]$M) Write-Host "[info] $M" -ForegroundColor Cyan   }

function Import-EnvironmentFile {
    param([string]$Path)
    if (-not (Test-Path $Path)) {
        Write-DevWarn ".env introuvable - valeurs par defaut utilisees."
        return
    }
    foreach ($line in Get-Content $Path) {
        if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$') {
            $name  = $Matches[1]
            $value = $Matches[2].Trim()
            if (($value.StartsWith('"') -and $value.EndsWith('"')) -or
                ($value.StartsWith("'") -and $value.EndsWith("'"))) {
                $value = $value.Substring(1, $value.Length - 2)
            }
            [Environment]::SetEnvironmentVariable($name, $value, "Process")
        }
    }
    Write-DevLog ".env charge"
}

function Set-DefaultEnvironment {
    param([string]$Name, [string]$Value)
    if (-not [Environment]::GetEnvironmentVariable($Name)) {
        [Environment]::SetEnvironmentVariable($name, $Value, "Process")
    }
}

function Test-TcpPort {
    param([string]$HostName, [int]$Port)
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $async = $client.BeginConnect($HostName, $Port, $null, $null)
        if (-not $async.AsyncWaitHandle.WaitOne(1000, $false)) { return $false }
        $client.EndConnect($async)
        return $true
    } catch { return $false }
    finally { $client.Dispose() }
}

function Get-PythonCommand {
    $p = Get-Command python -ErrorAction SilentlyContinue
    if ($p) { return $p.Source }
    $p = Get-Command py -ErrorAction SilentlyContinue
    if ($p) { return $p.Source }
    throw "Python introuvable. Installe Python 3.12+ et ajoute-le au PATH."
}

function Ensure-Venv {
    param([string]$ServiceDirectory)
    $venvPython = Join-Path $ServiceDirectory ".venv\Scripts\python.exe"
    if (-not (Test-Path $venvPython)) {
        $python = Get-PythonCommand
        $svcName = Split-Path $ServiceDirectory -Leaf
        Write-DevLog "Creation du venv pour $svcName..."
        & $python -m venv (Join-Path $ServiceDirectory ".venv")
    }
    $uvicornOk = $false
    try {
        & $venvPython -c "import uvicorn" 2>$null
        $uvicornOk = ($LASTEXITCODE -eq 0)
    } catch { $uvicornOk = $false }
    if (-not $uvicornOk) {
        $svcName = Split-Path $ServiceDirectory -Leaf
        Write-DevLog "Installation des dependances pour $svcName..."
        & $venvPython -m pip install --quiet --upgrade pip
        & $venvPython -m pip install --quiet -r (Join-Path $ServiceDirectory "requirements.txt")
    }
    return $venvPython
}

function Invoke-Migrations {
    param([string]$ServiceDirectory)
    $alembicExe = Join-Path $ServiceDirectory ".venv\Scripts\alembic.exe"
    $svcName = Split-Path $ServiceDirectory -Leaf
    if (-not (Test-Path $alembicExe)) {
        Write-DevWarn "alembic.exe absent dans $svcName - migrations ignorees."
        return
    }
    Write-DevLog "Migrations pour $svcName..."
    Push-Location $ServiceDirectory
    try {
        # alembic ecrit sur stderr meme en succes — on suspend ErrorActionPreference
        $prev = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        & $alembicExe upgrade head 2>&1 | ForEach-Object { Write-Host "  $_" }
        $ErrorActionPreference = $prev
    } finally {
        Pop-Location
    }
}

function Start-BackendService {
    param([string]$Name, [int]$Port, [string]$RelativeDirectory)
    $dir    = Join-Path $Root $RelativeDirectory
    $python = Ensure-Venv $dir
    $stdout = Join-Path $LogDirectory "$Name.out.log"
    $stderr = Join-Path $LogDirectory "$Name.err.log"
    $args   = @("-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "$Port", "--log-level", "info")
    Write-DevLog "Demarrage de $Name sur :$Port..."
    return Start-Process -FilePath $python -ArgumentList $args `
        -WorkingDirectory $dir `
        -RedirectStandardOutput $stdout -RedirectStandardError $stderr `
        -WindowStyle Hidden -PassThru
}

function Start-FrontendApp {
    param([string]$Name, [int]$Port)
    $appDir = Join-Path $Root "frontend\apps\$Name"
    $viteJs = Join-Path $appDir "node_modules\vite\bin\vite.js"
    $stdout = Join-Path $LogDirectory "frontend-$Name.out.log"
    $stderr = Join-Path $LogDirectory "frontend-$Name.err.log"
    if (Test-Path $viteJs) {
        Write-DevLog "Demarrage frontend $Name sur :$Port..."
        return Start-Process -FilePath "node" -ArgumentList @($viteJs, "--port", "$Port") `
            -WorkingDirectory $appDir `
            -RedirectStandardOutput $stdout -RedirectStandardError $stderr `
            -WindowStyle Hidden -PassThru
    }
    $pnpm = Get-Command pnpm.cmd -ErrorAction SilentlyContinue
    if (-not $pnpm) {
        Write-DevWarn "Vite absent et pnpm introuvable pour $Name - lance pnpm install dans frontend/"
        return $null
    }
    Write-DevLog "Demarrage frontend $Name avec pnpm sur :$Port..."
    return Start-Process -FilePath $pnpm.Source `
        -ArgumentList @("--filter", "@smartcity/$Name", "dev") `
        -WorkingDirectory (Join-Path $Root "frontend") `
        -RedirectStandardOutput $stdout -RedirectStandardError $stderr `
        -WindowStyle Hidden -PassThru
}

# ===========================================================================
# MAIN
# ===========================================================================

Import-EnvironmentFile (Join-Path $Root ".env")

Set-DefaultEnvironment "POSTGRES_HOST"             "localhost"
Set-DefaultEnvironment "POSTGRES_PORT"             "5432"
Set-DefaultEnvironment "POSTGRES_USER"             "postgres"
Set-DefaultEnvironment "POSTGRES_PASSWORD"         "SmartCityDb"
Set-DefaultEnvironment "POSTGRES_DB"               "smartcity_db"
Set-DefaultEnvironment "RABBITMQ_HOST"             "localhost"
Set-DefaultEnvironment "RABBITMQ_PORT"             "5672"
Set-DefaultEnvironment "RABBITMQ_USER"             "smartcity"
Set-DefaultEnvironment "RABBITMQ_PASSWORD"         "SmartCityRabbit"
Set-DefaultEnvironment "ENVIRONMENT"               "development"
Set-DefaultEnvironment "LOG_LEVEL"                 "INFO"
Set-DefaultEnvironment "SMTP_HOST"                 "localhost"
Set-DefaultEnvironment "SMTP_PORT"                 "1025"
Set-DefaultEnvironment "SMTP_USE_TLS"              "false"
Set-DefaultEnvironment "FRONTEND_URL"              "http://localhost:3000"
Set-DefaultEnvironment "USER_SERVICE_URL"          "http://localhost:8001"
Set-DefaultEnvironment "INCIDENT_SERVICE_URL"      "http://localhost:8002"
Set-DefaultEnvironment "DISPATCH_SERVICE_URL"      "http://localhost:8005"
Set-DefaultEnvironment "NOTIFICATION_SERVICE_URL"  "http://localhost:8006"

if ($CheckOnly) {
    Write-DevLog "Syntaxe PowerShell valide."
    exit 0
}

New-Item -ItemType Directory -Force -Path $LogDirectory | Out-Null

if (-not (Test-TcpPort $env:POSTGRES_HOST ([int]$env:POSTGRES_PORT))) {
    throw "PostgreSQL non disponible sur $($env:POSTGRES_HOST):$($env:POSTGRES_PORT). Lance d abord: docker compose up -d database"
}
Write-DevLog "PostgreSQL OK sur $($env:POSTGRES_HOST):$($env:POSTGRES_PORT)"

if (-not (Test-TcpPort $env:RABBITMQ_HOST ([int]$env:RABBITMQ_PORT))) {
    Write-DevWarn "RabbitMQ non disponible sur $($env:RABBITMQ_HOST):$($env:RABBITMQ_PORT). Lance: docker compose up -d rabbitmq"
} else {
    Write-DevLog "RabbitMQ OK sur $($env:RABBITMQ_HOST):$($env:RABBITMQ_PORT)"
}

$services = @(
    @{ Name = "user-service";         Port = 8001; Directory = "services\user-service"         },
    @{ Name = "incident-service";     Port = 8002; Directory = "services\incident-service"     },
    @{ Name = "dispatch-service";     Port = 8005; Directory = "services\dispatch-service"     },
    @{ Name = "notification-service"; Port = 8006; Directory = "services\notification-service" },
    @{ Name = "api-gateway";          Port = 8000; Directory = "services\api-gateway"          }
)

Write-Host ""
Write-DevLog "Application des migrations Alembic..."
foreach ($svc in $services) {
    if ($svc.Name -ne "api-gateway") {
        Invoke-Migrations (Join-Path $Root $svc.Directory)
    }
}

$processes = @()
try {
    foreach ($svc in $services) {
        $p = Start-BackendService $svc.Name $svc.Port $svc.Directory
        if ($p) { $processes += $p }
    }

    Start-Sleep -Seconds 5

    foreach ($app in @(@{Name="citizen";Port=3000}, @{Name="technician";Port=3001}, @{Name="admin";Port=3002})) {
        $p = Start-FrontendApp $app.Name $app.Port
        if ($p) { $processes += $p }
    }

    Write-Host ""
    Write-Host "========================================" -ForegroundColor Magenta
    Write-DevLog "Tous les services sont lances !"
    Write-Host ""
    Write-DevInfo "App Citoyens    : http://localhost:3000/citizen/"
    Write-DevInfo "App Techniciens : http://localhost:3001/"
    Write-DevInfo "App Admin       : http://localhost:3002/"
    Write-DevInfo "API Swagger     : http://localhost:8000/docs"
    Write-DevInfo "Logs            : $LogDirectory"
    Write-Host ""
    Write-Host "Appuyez sur Ctrl+C pour tout arreter." -ForegroundColor Yellow
    Write-Host "========================================" -ForegroundColor Magenta

    while ($true) {
        $running = @($processes | Where-Object { $_ -and -not $_.HasExited })
        if ($running.Count -eq 0) { break }
        Start-Sleep -Seconds 2
    }
} finally {
    Write-Host ""
    Write-DevLog "Arret de tous les services..."
    foreach ($p in $processes) {
        if ($p -and -not $p.HasExited) {
            Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
        }
    }
    Write-DevLog "Arret termine."
}
