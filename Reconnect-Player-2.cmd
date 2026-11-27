@echo off
cd /d "%~dp0"
node .\tools\start-network-game.js --second-profile
if errorlevel 1 pause
