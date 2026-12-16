@echo off
chcp 65001 >nul
setlocal

net session >nul 2>&1
if errorlevel 1 (
  echo Uruchamiam jako Administrator (jednorazowa zgoda UAC)...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b 0
)

set "EXE=%~dp0YTMHotkeys.exe"
if not exist "%EXE%" (
  echo BLAD: Brak pliku %EXE%
  pause
  exit /b 1
)

echo [1/3] Zatrzymuje stara instancje YTMHotkeys (jesli dziala)...
taskkill /IM YTMHotkeys.exe /F >nul 2>&1

echo [2/3] Tworze zadanie w Harmonogramie Windows (start przy logowaniu, bez pytan UAC)...
schtasks /Create /TN "YTMusicHotkeysAdmin" /TR "\"%EXE%\"" /SC ONLOGON /RL HIGHEST /F
if errorlevel 1 (
  echo BLAD przy tworzeniu zadania w Harmonogramie.
  pause
  exit /b 1
)

echo [3/3] Uruchamiam YTMHotkeys w tle...
schtasks /Run /TN "YTMusicHotkeysAdmin"
echo.
echo GOTOWE! Klawisze Page Up / Page Down dzialaja teraz rowniez w grach uruchamianych jako Administrator i z anti-cheatem.
timeout /t 4 /nobreak >nul
exit /b 0
