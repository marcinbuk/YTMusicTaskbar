@echo off
rem Page Up and Page Down in games that run as administrator. Windows asks for permission once.
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dp0AdminGameHotkeys.ps1" -Enable
"%SystemRoot%\System32\timeout.exe" /t 5 /nobreak >nul
