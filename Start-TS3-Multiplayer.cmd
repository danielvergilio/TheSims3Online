@echo off
cd /d "%~dp0"
node .\tools\start-two-games.js
if errorlevel 1 pause
