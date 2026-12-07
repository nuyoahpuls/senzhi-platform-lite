@echo off
setlocal
pushd "%~dp0" || exit /b 1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-demo.ps1" %*
set "result=%errorlevel%"
if not "%result%"=="0" pause
popd
exit /b %result%
