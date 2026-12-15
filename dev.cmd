@echo off
setlocal
cd /d "%~dp0"
set "TOOLS=%~dp0.tools\node-v24.24.0-win-x64"
if exist "%TOOLS%\npm.cmd" set "PATH=%TOOLS%;%PATH%"
set "npm_config_cache=%~dp0.npm-cache"
if /I "%~1"=="check" goto check
if not "%~1"=="" (
  echo Usage: dev.cmd [check]
  exit /b 1
)
call npm.cmd run dev -- --open
exit /b %errorlevel%
:check
call npm.cmd run check
exit /b %errorlevel%
