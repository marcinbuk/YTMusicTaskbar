@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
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
  echo BLAD: Nie znaleziono Node.js ^(node.exe^). Zainstaluj Node.js LTS i uruchom skrypt ponownie.
  pause
  exit /b 1
)

if not exist "%PATCHER%" (
  echo BLAD: Brak pliku %PATCHER%
  pause
  exit /b 1
)

echo [1/4] Zamykam YouTube Music i stary mostek...
taskkill /IM "YouTube Music.exe" /F >nul 2>&1
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -like '*ytm_pear_bridge.mjs*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1
timeout /t 2 /nobreak >nul

echo [2/4] Nakladam poprawki Pear Desktop ^(ukryty start, API, playlisty, shuffle^)...
"%NODE%" "%PATCHER%" --configure-config --force
if errorlevel 1 (
  echo.
  echo BLAD: Nie udalo sie spatchowac Pear Desktop. Upewnij sie, ze YouTube Music Desktop App jest zainstalowany i zamkniety.
  pause
  exit /b 1
)

echo [3/4] Uruchamiam YouTube Music w tle i mostek...
start "" wscript.exe //B "%YTMVBS%"
timeout /t 2 /nobreak >nul
start "" wscript.exe //B "%BRIDGE%"
timeout /t 1 /nobreak >nul

echo [4/4] Odswiezam / uruchamiam Rainmeter...
if exist "%RM%" (
  tasklist /FI "IMAGENAME eq Rainmeter.exe" 2>nul | find /I "Rainmeter.exe" >nul
  if errorlevel 1 (
    start "" "%RM%"
  ) else (
    "%RM%" !RefreshApp
  )
)

echo.
echo GOTOWE! YouTube Music dziala w tle, mostek i widzet sa aktywne.
timeout /t 2 /nobreak >nul
exit /b 0
