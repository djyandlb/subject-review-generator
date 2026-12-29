@echo off
chcp 65001 >nul
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0refresh.ps1"
if errorlevel 1 (
  echo.
  pause
  exit /b 1
)
start "" "%~dp0index.html"
