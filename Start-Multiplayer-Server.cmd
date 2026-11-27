@echo off
cd /d "%~dp0"
node .\tools\start-network-server.js
if errorlevel 1 pause
