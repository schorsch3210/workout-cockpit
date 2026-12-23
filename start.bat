@echo off
cd /d "%~dp0"
start "" http://localhost:5174
"%ProgramFiles%\nodejs\node.exe" scripts\server.mjs
pause
