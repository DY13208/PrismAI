@echo off
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\upgrade.ps1"
set code=%errorlevel%
echo.
pause
exit /b %code%
