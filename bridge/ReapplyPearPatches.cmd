@echo off
chcp 65001 >nul
rem No delayed expansion: it would eat the "!" of "!RefreshApp" below and start a second Rainmeter instead of refreshing it
setlocal
set "BRIDGE_DIR=%~dp0"
set "BRIDGE=%BRIDGE_DIR%ytm_pear_bridge.vbs"
set "YTMVBS=%BRIDGE_DIR%ytm_daemon.vbs"
set "PATCHER=%BRIDGE_DIR%patch_pear_asar.mjs"
set "RM=%ProgramFiles%\Rainmeter\Rainmeter.exe"

set "NODE="
for /f "delims=" %%I in ('where node.exe 2^>nul') do if not defined NODE set "NODE=%%I"
if not defined NODE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODE if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE=%ProgramFiles(x86)%\nodejs\node.exe"
if not defined NODE (
  for /d %%D in ("%USERPROFILE%\.tools\node\*") do (
    if exist "%%~fD\node.exe" set "NODE=%%~fD\node.exe"
  )
)

if not defined NODE (
  echo ERROR: Node.js ^(node.exe^) was not found. Install Node.js LTS and run this script again.
  pause
  exit /b 1
)

if not exist "%PATCHER%" (
  echo ERROR: Required file not found: %PATCHER%
  pause
  exit /b 1
)

echo [1/4] Closing YouTube Music and the old bridge...
taskkill /IM "YouTube Music.exe" /F >nul 2>&1
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -like '*ytm_pear_bridge.mjs*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1
timeout /t 2 /nobreak >nul

echo [2/4] Applying Pear Desktop patches ^(background launch, API, playlists, shuffle^)...
"%NODE%" "%PATCHER%" --configure-config --keep-options --force
rem Exit code 2: this YouTube Music version is not supported yet and was left unchanged, so just start it again
if errorlevel 2 (
  echo.
  timeout /t 10 /nobreak >nul
) else if errorlevel 1 (
  echo.
  echo ERROR: Could not patch Pear Desktop. Make sure YouTube Music Desktop App is installed and closed.
  pause
  exit /b 1
)

echo [3/4] Starting YouTube Music in the background and launching the bridge...
start "" wscript.exe //B "%YTMVBS%"
timeout /t 2 /nobreak >nul
start "" wscript.exe //B "%BRIDGE%"
timeout /t 1 /nobreak >nul

echo [4/4] Refreshing or starting Rainmeter...
if exist "%RM%" (
  tasklist /FI "IMAGENAME eq Rainmeter.exe" 2>nul | find /I "Rainmeter.exe" >nul
  if errorlevel 1 (
    start "" "%RM%"
  ) else (
    "%RM%" !RefreshApp
  )
)

echo.
echo DONE! YouTube Music is running in the background, and the bridge and widget are active.
timeout /t 2 /nobreak >nul
exit /b 0
