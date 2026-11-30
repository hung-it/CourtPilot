$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$OutputEncoding = [Console]::OutputEncoding
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
$dockerCommand = Get-Command docker.exe -ErrorAction SilentlyContinue
$docker = if ($dockerCommand) { $dockerCommand.Source } else { Join-Path $env:ProgramFiles 'Docker/Docker/resources/bin/docker.exe' }
if (!(Test-Path -LiteralPath $docker)) { throw 'Cần cài Docker Desktop và mở Docker Engine trước.' }
$composeArgs = @('compose', '-p', 'courtpilot')
function Assert-DockerExit([string]$message) {
    if ($LASTEXITCODE -ne 0) { throw $message }
}
function Test-Api([string]$url) {
    try { return (Invoke-WebRequest $url -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200 } catch { return $false }
}
& $docker info --format '{{.ServerVersion}}'
Assert-DockerExit 'Mở Docker Desktop và chờ Engine Running.'
& $docker @composeArgs config --quiet
Assert-DockerExit 'Cấu hình Docker Compose không hợp lệ.'
& $docker @composeArgs up -d --wait --wait-timeout 90 postgres
Assert-DockerExit 'PostgreSQL chưa sẵn sàng. Kiểm tra docker compose logs postgres.'
# Preserve an archive before applying upgrades to an existing development volume.
$backupFolder = Join-Path $root 'backups'
New-Item -ItemType Directory -Path $backupFolder -Force | Out-Null
$backupName = 'shared-before-upgrade-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.dump'
& $docker @composeArgs exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f /tmp/bcm-before-upgrade.dump'
Assert-DockerExit 'Database backup failed; no upgrades applied.'
& $docker @composeArgs exec -T postgres pg_restore --list /tmp/bcm-before-upgrade.dump | Out-Null
Assert-DockerExit 'Backup archive validation failed; no upgrades applied.'
& $docker @composeArgs cp postgres:/tmp/bcm-before-upgrade.dump (Join-Path $backupFolder $backupName)
Assert-DockerExit 'Cannot preserve backup on host; no upgrades applied.'
# Mount init chỉ chạy cho volume mới. Volume đang có cần các migration cộng thêm, chạy lại an toàn.
$upgrades = Get-Content -Raw db/migration-manifest.json | ConvertFrom-Json | Where-Object kind -eq 'upgrade'
foreach ($step in $upgrades) {
    $migration = Split-Path $step.file -Leaf
    & $docker @composeArgs cp (Join-Path $root "db/upgrades/$migration") "postgres:/tmp/bcm-$migration"
    Assert-DockerExit "Không copy được $migration."
    $upgradeCommand = 'psql -X -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -f /tmp/bcm-' + $migration
    & $docker @composeArgs exec -T postgres sh -c $upgradeCommand
    Assert-DockerExit "Migration $migration thất bại; chưa chuyển giao diện. Kiểm tra log và bản sao lưu DB."
}
& $docker @composeArgs cp (Join-Path $root 'db/checks/verify-runtime.sql') 'postgres:/tmp/bcm-verify-runtime.sql'
Assert-DockerExit 'Không copy được kiểm tra dữ liệu runtime.'
& $docker @composeArgs exec -T postgres psql -X -U bcm_admin -d badminton_court_db -v ON_ERROR_STOP=1 -f /tmp/bcm-verify-runtime.sql
Assert-DockerExit 'Dữ liệu DB gốc chưa qua kiểm tra nghiệp vụ; chưa khởi động backend.'
& $docker @composeArgs up -d --build backend
Assert-DockerExit 'Không build/khởi động được backend chung.'
$apiAddress = & $docker @composeArgs port backend 8080
Assert-DockerExit 'Không tìm được cổng API của CourtPilot.'
$backendReady = $false
for ($attempt = 0; $attempt -lt 20; $attempt++) {
    if (Test-Api "http://$apiAddress/api/health") { $backendReady = $true; break }
    Start-Sleep -Seconds 2
}
if (!$backendReady) { throw 'Backend Docker chưa healthy; kiểm tra docker compose logs backend.' }
# Both frontends run in the same Compose project and proxy to this backend.
& $docker @composeArgs up -d --build web-admin web-user
Assert-DockerExit 'Không build/khởi động được giao diện Docker.'
foreach ($service in @('web-admin','web-user')) {
    $address = & $docker @composeArgs port $service 80
    Assert-DockerExit "Không tìm được cổng của $service."
    $siteReady=$false
    for ($attempt=0; $attempt -lt 20; $attempt++) {
        if (Test-Api "http://$address/api/health") { $siteReady=$true; break }
        Start-Sleep -Seconds 2
    }
    if (!$siteReady) { throw "$service chưa kết nối được API." }
    Write-Host "$service http://$address/"
}
Write-Host "Docker API http://$apiAddress/api/health"
