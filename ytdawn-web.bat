@echo off
REM YTDawn Web - double-click to open the downloader in your browser.
python "%~dp0web\run.py" %*
if errorlevel 1 pause
