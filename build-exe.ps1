# Builds YT Dawn for Windows.
#
#   powershell -ExecutionPolicy Bypass -File build-exe.ps1
#       -> release\YTDawn\YTDawn.exe          (stops a running YT Dawn first: it locks its files)
#   powershell -ExecutionPolicy Bypass -File build-exe.ps1 -Dist release-new
#       -> release-new\YTDawn\...             (safe while YT Dawn is running / downloading)
#
# Every build is self-contained and ready to share:
#   YTDawn\YTDawn.exe + _internal\ (Python, yt-dlp, the app)
#   YTDawn\bin\       ffmpeg (joins video + audio) and deno (YouTube needs a JavaScript runtime)
#   <Dist>\YTDawn-Windows.zip   <- send this file. Unzip anywhere, double-click YTDawn.exe.
#
# Needs on THIS PC: Python 3.10+, ffmpeg on PATH (its folder is copied), internet (deno download).
param([string]$Dist = 'release')
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$web  = Join-Path $root 'web'
$py   = Join-Path $web '.venv\Scripts\python.exe'
$work = Join-Path $env:TEMP 'ytdawn-build'
$dist = if ([IO.Path]::IsPathRooted($Dist)) { $Dist } else { Join-Path $root $Dist }
$app  = Join-Path $dist 'YTDawn'

if (-not (Test-Path $py)) { python -m venv (Join-Path $web '.venv') }
& $py -m pip install -q --disable-pip-version-check -r (Join-Path $web 'requirements.txt') pyinstaller pystray pillow
if ($LASTEXITCODE -ne 0) { throw 'pip install failed' }

# a running YTDawn.exe locks its own folder, so only stop it when rebuilding that folder
$running = Get-Process YTDawn -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($app, 'OrdinalIgnoreCase') }
if ($running) { $running | Stop-Process -Force; Start-Sleep 2 }

& $py -m PyInstaller --noconfirm --clean --onedir --windowed --name YTDawn `
    --icon (Join-Path $web 'ytdawn.ico') `
    --add-data "$(Join-Path $web 'frontend\dist');frontend\dist" `
    --add-data "$(Join-Path $web 'ytdawn.ico');." `
    --paths $web --hidden-import server `
    --collect-all yt_dlp --collect-all yt_dlp_ejs `
    --collect-submodules uvicorn --collect-submodules pystray --collect-data certifi `
    --distpath $dist --workpath $work --specpath $work `
    (Join-Path $web 'app.py')
if ($LASTEXITCODE -ne 0) { throw 'PyInstaller failed' }

# ---- bundle ffmpeg + deno so the app works on a PC that has neither
$bin = Join-Path $app 'bin'
New-Item -ItemType Directory -Force $bin | Out-Null

$ffmpeg = (Get-Command ffmpeg -ErrorAction SilentlyContinue).Source
if (-not $ffmpeg -and (Test-Path 'C:\ffmpeg\bin\ffmpeg.exe')) { $ffmpeg = 'C:\ffmpeg\bin\ffmpeg.exe' }
if (-not $ffmpeg) { throw 'ffmpeg not found on PATH (needed to bundle it)' }
$ffdir = Split-Path $ffmpeg
# ffmpeg.exe + ffprobe.exe and the DLLs they load (a "shared" build); ffplay is not needed
Get-ChildItem $ffdir -File | Where-Object { $_.Name -match '^(ffmpeg|ffprobe)\.exe$|\.dll$' } | Copy-Item -Destination $bin -Force

$denoZip = Join-Path $env:TEMP 'ytdawn-deno.zip'
$denoAge = if (Test-Path $denoZip) { (Get-Date) - (Get-Item $denoZip).LastWriteTime } else { [TimeSpan]::MaxValue }
if ($denoAge.TotalDays -gt 7) {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $ProgressPreference = 'SilentlyContinue'
    Invoke-WebRequest 'https://github.com/denoland/deno/releases/latest/download/deno-x86_64-pc-windows-msvc.zip' -OutFile $denoZip -UseBasicParsing
}
Expand-Archive $denoZip $bin -Force

# ---- a short read-me + the zip to share
@"
YT x DAWN  -  paste a YouTube link, pick a quality, download (video + audio).

1. Unzip this folder anywhere (for example Documents\YTDawn). Keep everything together.
2. Double-click YTDawn.exe. Your browser opens the app; a yellow icon sits in the tray.
3. First start only: if Windows SmartScreen says "Windows protected your PC",
   click "More info" -> "Run anyway". If Windows Firewall asks, click "Allow"
   (only needed to use it from a phone on the same Wi-Fi).

Quit: right-click the tray icon -> Quit.
Nothing else to install: Python, yt-dlp, ffmpeg and deno are inside.
"@ | Set-Content -Encoding UTF8 (Join-Path $app 'READ ME.txt')

$zip = Join-Path $dist 'YTDawn-Windows.zip'
Remove-Item $zip -ErrorAction SilentlyContinue
$ProgressPreference = 'SilentlyContinue'
Compress-Archive -Path $app -DestinationPath $zip -CompressionLevel Optimal
Write-Host "Built: $app\YTDawn.exe" -ForegroundColor Green
Write-Host "Share: $zip ($([math]::Round((Get-Item $zip).Length / 1MB)) MB)" -ForegroundColor Green
