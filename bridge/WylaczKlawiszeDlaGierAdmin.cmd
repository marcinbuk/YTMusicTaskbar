@echo off
chcp 65001 >nul
setlocal

net session >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b 0
)

taskkill /IM YTMHotkeys.exe /F >nul 2>&1
schtasks /Delete /TN "YTMusicHotkeysAdmin" /F >nul 2>&1
echo YTMHotkeys helper disabled for administrator-level games.
timeout /t 3 /nobreak >nul
exit /b 0
