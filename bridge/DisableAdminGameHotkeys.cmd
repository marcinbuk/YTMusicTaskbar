@echo off
rem Removes the helper for games that run as administrator. Windows asks for permission.
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dp0AdminGameHotkeys.ps1" -Disable
"%SystemRoot%\System32\timeout.exe" /t 5 /nobreak >nul
