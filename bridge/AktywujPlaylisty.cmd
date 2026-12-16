@echo off
chcp 65001 >nul
setlocal
set "RES=%LOCALAPPDATA%\Programs\youtube-music\resources"
set "EXE=%LOCALAPPDATA%\Programs\youtube-music\YouTube Music.exe"
set "CFG=%APPDATA%\YouTube Music\config.json"
set "NODE=node.exe"
set "BRIDGE=%~dp0ytm_pear_bridge.vbs"
set "YTMVBS=%~dp0ytm_daemon.vbs"

echo [1/4] Zamykam YouTube Music i stary mostek...
taskkill /IM "YouTube Music.exe" /F >nul 2>&1
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -like '*ytm_pear_bridge.mjs*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1
timeout /t 2 /nobreak >nul

if not exist "%RES%\app.asar.patched" (
  echo BLAD: Brak pliku %RES%\app.asar.patched
  pause
  exit /b 1
)

if not exist "%RES%\app.asar.orig" (
  echo [2/4] Tworze kopie zapasowa app.asar.orig...
  copy /Y "%RES%\app.asar" "%RES%\app.asar.orig" >nul
)

echo [3/4] Aktywuje poprawki ukrytego startu w zasobniku, sterowania i playlist...
set "COPIED=0"
for /L %%i in (1,1,6) do (
  copy /Y "%RES%\app.asar.patched" "%RES%\app.asar" >nul 2>&1
  if not errorlevel 1 (
    set "COPIED=1"
    goto :copied_ok
  )
  timeout /t 1 /nobreak >nul
)

:copied_ok
if "%COPIED%"=="0" (
  echo BLAD: Nie udalo sie podmienic app.asar. Zamknij recznie YouTube Music z zasobnika i uruchom ponownie ten skrypt.
  pause
  exit /b 1
)

where node.exe >nul 2>&1 && (
  node.exe -e "const fs=require('fs'),p=process.argv[1];if(fs.existsSync(p)){const j=JSON.parse(fs.readFileSync(p,'utf8'));j.options=j.options||{};j.options.tray=true;j.options.appVisible=false;j.options.startAtLogin=true;j.options.autoUpdates=false;fs.writeFileSync(p,JSON.stringify(j,null,'\t'),'utf8');}" "%CFG%" >nul 2>&1
)

echo [4/4] Uruchamiam YouTube Music calkowicie w tle, mostek i odswiezam Rainmeter...
start "" wscript.exe //B "%YTMVBS%"
timeout /t 2 /nobreak >nul
start "" wscript.exe //B "%BRIDGE%"
timeout /t 1 /nobreak >nul
if exist "%ProgramFiles%\Rainmeter\Rainmeter.exe" (
  tasklist /FI "IMAGENAME eq Rainmeter.exe" 2>nul | find /I "Rainmeter.exe" >nul
  if errorlevel 1 (
    start "" "%ProgramFiles%\Rainmeter\Rainmeter.exe"
  ) else (
    "%ProgramFiles%\Rainmeter\Rainmeter.exe" !RefreshApp
  )
)
echo.
echo GOTOWE! YouTube Music dziala calkowicie ukryte w tle (bez okna, paska zadan i zasobnika).
timeout /t 2 /nobreak >nul
exit /b 0
