# Creates "YT Dawn" shortcuts on the Desktop and in the Start menu (search "YT Dawn").
# Clicking one starts YTDawn hidden (no console window) and opens it in your browser;
# if it is already running it just opens the tab. "Stop YT Dawn" (Start menu) stops it.
# Run once:  powershell -ExecutionPolicy Bypass -File install-shortcuts.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$run  = Join-Path $root 'web\run.py'
$icon = Join-Path $root 'web\ytdawn.ico'

$py = (Get-Command python -ErrorAction Stop).Source
$pyw = Join-Path (Split-Path $py) 'pythonw.exe'
if (-not (Test-Path $pyw)) { $pyw = $py }

$shell = New-Object -ComObject WScript.Shell
function New-Shortcut($path, $arguments, $desc) {
    $s = $shell.CreateShortcut($path)
    $s.TargetPath = $pyw
    $s.Arguments = "`"$run`" $arguments"
    $s.WorkingDirectory = Join-Path $root 'web'
    $s.IconLocation = "$icon,0"
    $s.Description = $desc
    $s.Save()
}
$desktop = [Environment]::GetFolderPath('Desktop')
$startMenu = Join-Path ([Environment]::GetFolderPath('Programs')) 'YT Dawn'
New-Item -ItemType Directory -Force $startMenu | Out-Null

New-Shortcut (Join-Path $desktop 'YT Dawn.lnk') '--background' 'Open the YT Dawn downloader'
New-Shortcut (Join-Path $startMenu 'YT Dawn.lnk') '--background' 'Open the YT Dawn downloader'
New-Shortcut (Join-Path $startMenu 'Stop YT Dawn.lnk') '--stop' 'Stop the YT Dawn background server'
Write-Host "Shortcuts created: Desktop + Start menu (search 'YT Dawn')." -ForegroundColor Green
