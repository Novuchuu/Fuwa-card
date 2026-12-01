@echo off
rem Builds Fuwa Cards from the app folder and installs it, in a small window that shows the steps.
start "" powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0tools\updater.ps1"
