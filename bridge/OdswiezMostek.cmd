@echo off
chcp 65001 >nul
setlocal
set "BRIDGE=%~dp0ytm_pear_bridge.vbs"
set "YTMVBS=%~dp0ytm_daemon.vbs"
set "RM=%ProgramFiles%\Rainmeter\Rainmeter.exe"

echo [1/2] Checking that YouTube Music is running in the background, then restarting the bridge...
if exist "%YTMVBS%" (
  tasklist /FI "IMAGENAME eq YouTube Music.exe" 2>nul | find /I "YouTube Music.exe" >nul
  if errorlevel 1 (
    start "" wscript.exe //B "%YTMVBS%"
    timeout /t 2 /nobreak >nul
  )
)
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -like '*ytm_pear_bridge.mjs*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1
timeout /t 1 /nobreak >nul
start "" wscript.exe //B "%BRIDGE%"
timeout /t 1 /nobreak >nul

echo [2/2] Refreshing or starting Rainmeter...
if exist "%RM%" (
  tasklist /FI "IMAGENAME eq Rainmeter.exe" 2>nul | find /I "Rainmeter.exe" >nul
  if errorlevel 1 (
    start "" "%RM%"
  ) else (
    "%RM%" !RefreshApp
  )
)
echo.
echo DONE! The widget and bridge are running.
timeout /t 2 /nobreak >nul
exit /b 0
