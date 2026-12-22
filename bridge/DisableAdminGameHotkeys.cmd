@echo off
chcp 65001 >nul
setlocal
set "SELF=%~f0"

net session >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -Command "Start-Process -FilePath $env:SELF -Verb RunAs"
  exit /b 0
)

taskkill /IM YTMHotkeys.exe /F >nul 2>&1
schtasks /Delete /TN "YTMusicHotkeysAdmin" /F >nul 2>&1
set "DIR=%ProgramW6432%"
if not defined DIR set "DIR=%ProgramFiles%"
set "DIR=%DIR%\YTMusicTaskbar"
if exist "%DIR%\YTMHotkeys.exe" (
  timeout /t 1 /nobreak >nul
  del /F /Q "%DIR%\YTMHotkeys.exe" >nul 2>&1
  rmdir "%DIR%" >nul 2>&1
)
echo YTMHotkeys helper disabled for administrator-level games.
timeout /t 3 /nobreak >nul
exit /b 0
