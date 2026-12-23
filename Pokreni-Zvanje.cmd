@echo off
setlocal
cd /d "%~dp0" || exit /b 1
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Potreban je Node.js 22.14 ili noviji. https://nodejs.org/
  pause
  exit /b 1
)
node.exe server\desktop.js
if errorlevel 1 pause
