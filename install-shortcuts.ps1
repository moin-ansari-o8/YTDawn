# Creates "YT Dawn" shortcuts on the Desktop and in the Start menu (search "YT Dawn").
# Uses release\YTDawn\YTDawn.exe when it has been built (tray icon app),
# otherwise the Python launcher (web\run.py, hidden).
# Run once:  powershell -ExecutionPolicy Bypass -File install-shortcuts.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$exe  = Join-Path $root 'release\YTDawn\YTDawn.exe'
$icon = Join-Path $root 'web\ytdawn.ico'

if (Test-Path $exe) {
    $target = $exe; $openArgs = ''; $stopArgs = '--stop'; $workDir = Split-Path $exe
} else {
    $py = (Get-Command python -ErrorAction Stop).Source
    $target = Join-Path (Split-Path $py) 'pythonw.exe'
    if (-not (Test-Path $target)) { $target = $py }
    $run = Join-Path $root 'web\run.py'
    $openArgs = "`"$run`" --background"; $stopArgs = "`"$run`" --stop"; $workDir = Join-Path $root 'web'
}

$shell = New-Object -ComObject WScript.Shell
function New-Shortcut($path, $arguments, $desc) {
    $s = $shell.CreateShortcut($path)
    $s.TargetPath = $target
    $s.Arguments = $arguments
    $s.WorkingDirectory = $workDir
    $s.IconLocation = "$icon,0"
    $s.Description = $desc
    $s.Save()
}
$desktop = [Environment]::GetFolderPath('Desktop')
$startMenu = Join-Path ([Environment]::GetFolderPath('Programs')) 'YT Dawn'
New-Item -ItemType Directory -Force $startMenu | Out-Null

New-Shortcut (Join-Path $desktop 'YT Dawn.lnk') $openArgs 'Open the YT Dawn downloader'
New-Shortcut (Join-Path $startMenu 'YT Dawn.lnk') $openArgs 'Open the YT Dawn downloader'
New-Shortcut (Join-Path $startMenu 'Stop YT Dawn.lnk') $stopArgs 'Stop YT Dawn'
Write-Host "Shortcuts point to: $target $openArgs" -ForegroundColor Green
