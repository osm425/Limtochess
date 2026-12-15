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
node -e "fetch('http://127.0.0.1:5187/',{signal:AbortSignal.timeout(1200)}).then(r=>r.text()).then(t=>process.exit(t.includes('Unveiled Essence')?0:1)).catch(()=>process.exit(1))"
if not errorlevel 1 (
  start "" "http://127.0.0.1:5187/"
  exit /b 0
)
call npm.cmd run dev -- --port 5187 --strictPort --open
exit /b %errorlevel%
:check
call npm.cmd run check
exit /b %errorlevel%
