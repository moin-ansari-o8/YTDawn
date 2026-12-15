@echo off
echo Setting up YTDawn...
set "TARGET_DIR=%~dp0"
set "TARGET_DIR=%TARGET_DIR:~0,-1%"

echo Adding %TARGET_DIR% to User PATH...
powershell -Command "$path = [Environment]::GetEnvironmentVariable('Path', 'User'); if ($path -notmatch [regex]::Escape('%TARGET_DIR%')) { [Environment]::SetEnvironmentVariable('Path', $path + ';%TARGET_DIR%', 'User'); Write-Host 'Successfully added to PATH.' -ForegroundColor Green } else { Write-Host 'Directory is already in PATH.' -ForegroundColor Yellow }"

echo.
echo ===================================================
echo Setup Complete!
echo You can now use the 'ytdawn' command in any NEW CMD or PowerShell window.
echo ===================================================
pause
