@echo off
rem Rebuilds Fuwa Cards after the code in the app folder has changed and installs the new version.
start "" conhost.exe --headless powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0tools\updater.ps1"
