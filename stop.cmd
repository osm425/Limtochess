@echo off
setlocal
cd /d "%~dp0" || exit /b 1
for /f "tokens=2 delims=:" %%C in ('chcp') do set "oldcp=%%C"
chcp 65001 >nul
echo 게임 서버를 확인하는 중입니다...

powershell.exe -NoLogo -NoProfile -NonInteractive -Command ^
  "$ErrorActionPreference='Stop'; $port=5187; $root=(Get-Location).Path;" ^
  "$listener=Get-NetTCPConnection -State Listen | Where-Object { $_.LocalAddress -eq '127.0.0.1' -and $_.LocalPort -eq $port };" ^
  "if(-not $listener){ exit 2 };" ^
  "$server=Get-Process -Id $listener.OwningProcess; $null=$server.Handle;" ^
  "$info=Get-CimInstance Win32_Process -Filter ('ProcessId='+$server.Id);" ^
  "$argsLine=$info.CommandLine.Replace([char]34,[char]32).Replace('/','\');" ^
  "$vite=Join-Path $root 'node_modules\vite\bin\vite.js';" ^
  "$shim=Join-Path $root 'node_modules\.bin\..\vite\bin\vite.js';" ^
  "$argsLine=$argsLine.Replace('\\','\');" ^
  "$absolute=$argsLine -match ('\s(?:'+[regex]::Escape($vite)+'|'+[regex]::Escape($shim)+')\s');" ^
  "$bundled=$info.ExecutablePath -eq (Join-Path $root '.tools\node-v24.24.0-win-x64\node.exe');" ^
  "$relative=$bundled -and $argsLine -match '\s(?:\.\\)?node_modules\\vite\\bin\\vite\.js\s';" ^
  "if($info.Name -ne 'node.exe' -or -not ($absolute -or $relative) -or $argsLine -notmatch ('\s--port(?:\s+|=)'+$port+'(?:\s|$)')){ exit 3 };" ^
  "$server.Kill(); if(-not $server.WaitForExit(5000)){ exit 1 }; exit 0"

set "result=%errorlevel%"
if "%result%"=="0" echo 게임 서버를 종료했습니다.
if "%result%"=="2" echo 게임 서버가 이미 꺼져 있습니다.
if "%result%"=="2" set "result=0"
if "%result%"=="3" echo 5187번 포트를 사용 중인 프로그램이 이 프로젝트의 서버인지 확인할 수 없어 종료하지 않았습니다.
if not "%result%"=="0" if not "%result%"=="3" echo 서버 종료에 실패했습니다. 위 오류를 확인해 주세요.
if "%result%"=="0" (timeout /t 3 /nobreak >nul 2>nul) else (pause)
if defined oldcp chcp %oldcp% >nul
exit /b %result%
