@echo off
setlocal
pushd "%~dp0" || exit /b 1
echo Starting Senzhi Platform on http://127.0.0.1:18690/ ...
java -jar target\senzhi.war
popd
