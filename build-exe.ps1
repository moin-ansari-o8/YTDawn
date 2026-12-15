# Builds release\YTDawn\YTDawn.exe (a folder app: keep the whole YTDawn folder together).
# Run from PowerShell:  powershell -ExecutionPolicy Bypass -File build-exe.ps1
# Needs: Python 3.10+, and the UI already built in web\frontend\dist (it is committed).
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$web  = Join-Path $root 'web'
$py   = Join-Path $web '.venv\Scripts\python.exe'
$work = Join-Path $env:TEMP 'ytdawn-build'

if (-not (Test-Path $py)) { python -m venv (Join-Path $web '.venv') }
& $py -m pip install -q --disable-pip-version-check -r (Join-Path $web 'requirements.txt') pyinstaller pystray pillow
if ($LASTEXITCODE -ne 0) { throw 'pip install failed' }

# a running YTDawn.exe locks its files
Get-Process YTDawn -ErrorAction SilentlyContinue | Stop-Process -Force

& $py -m PyInstaller --noconfirm --clean --onedir --windowed --name YTDawn `
    --icon (Join-Path $web 'ytdawn.ico') `
    --add-data "$(Join-Path $web 'frontend\dist');frontend\dist" `
    --add-data "$(Join-Path $web 'ytdawn.ico');." `
    --paths $web --hidden-import server `
    --collect-all yt_dlp --collect-all yt_dlp_ejs `
    --collect-submodules uvicorn --collect-submodules pystray --collect-data certifi `
    --distpath (Join-Path $root 'release') --workpath $work --specpath $work `
    (Join-Path $web 'app.py')
if ($LASTEXITCODE -ne 0) { throw 'PyInstaller failed' }
Write-Host "Built: $(Join-Path $root 'release\YTDawn\YTDawn.exe')" -ForegroundColor Green
