@echo off
chcp 65001 >nul
setlocal
set "SELF=%~f0"

net session >nul 2>&1
if errorlevel 1 (
  echo Restarting as administrator ^(one-time UAC approval^)...
  powershell -NoProfile -Command "Start-Process -FilePath $env:SELF -Verb RunAs"
  exit /b 0
)

set "SRC=%~dp0YTMHotkeys.exe"
if not exist "%SRC%" (
  echo ERROR: Required file not found: "%SRC%"
  pause
  exit /b 1
)
rem Windows will start the helper with administrator rights, so it goes where only administrators can change it
set "DIR=%ProgramW6432%"
if not defined DIR set "DIR=%ProgramFiles%"
set "DIR=%DIR%\YTMusicTaskbar"
set "EXE=%DIR%\YTMHotkeys.exe"

echo [1/3] Stopping any running YTMHotkeys instance...
taskkill /IM YTMHotkeys.exe /F >nul 2>&1

echo [2/3] Installing the helper and a Windows logon task (runs without another UAC prompt)...
if not exist "%DIR%" mkdir "%DIR%"
set TRIES=0
:copy
copy /Y "%SRC%" "%EXE%" >nul 2>&1 && goto copied
set /a TRIES+=1
if %TRIES% lss 5 (
  timeout /t 1 /nobreak >nul
  goto copy
)
echo ERROR: Could not copy the helper to "%DIR%"
pause
exit /b 1

:copied
schtasks /Create /TN "YTMusicHotkeysAdmin" /TR "\"%EXE%\"" /SC ONLOGON /RL HIGHEST /F
if errorlevel 1 (
  echo ERROR: Could not create the scheduled task.
  pause
  exit /b 1
)

echo [3/3] Starting YTMHotkeys in the background...
schtasks /Run /TN "YTMusicHotkeysAdmin"
echo.
echo DONE! Page Up and Page Down now work in games running as administrator, including games with anti-cheat.
timeout /t 4 /nobreak >nul
exit /b 0
