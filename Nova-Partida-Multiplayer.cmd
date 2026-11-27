@echo off
cd /d "%~dp0"
node .\tools\start-two-games.js --new-session
if errorlevel 1 pause
