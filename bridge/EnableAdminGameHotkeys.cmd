@echo off
chcp 65001 >nul
setlocal

net session >nul 2>&1
if errorlevel 1 (
  echo Restarting as administrator ^(one-time UAC approval^)...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b 0
)

set "EXE=%~dp0YTMHotkeys.exe"
if not exist "%EXE%" (
  echo ERROR: Required file not found: %EXE%
  pause
  exit /b 1
)

echo [1/3] Stopping any running YTMHotkeys instance...
taskkill /IM YTMHotkeys.exe /F >nul 2>&1

echo [2/3] Creating a Windows logon task (runs without another UAC prompt)...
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
