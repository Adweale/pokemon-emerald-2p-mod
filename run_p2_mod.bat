@echo off
TITLE Pokeemerald Browser-Controlled Player 2 Mod Launcher
echo === Pokeemerald Browser-Controlled Player 2 Mod ===

REM 1. Check for Node.js or Python server availability
where node >nul 2>&1
if %errorlevel% equ 0 (
    set "SERVER_CMD=node tools/p2_bridge/server/server.js"
    goto :START_SERVER
)

where python >nul 2>&1
if %errorlevel% equ 0 (
    set "SERVER_CMD=python tools/p2_bridge/server/server.py"
    goto :START_SERVER
)

echo [Error] Neither Node.js nor Python was found in your PATH. Please install Node.js or Python to run the P2 bridge server.
pause
exit /b 1

:START_SERVER
REM 2. Export symbols if map exists
if exist pokeemerald.map (
    echo [Run] Exporting memory symbols...
    python tools/p2_bridge/export_symbols.py
)

REM 3. Start Bridge Server in a new window (escaped ampersand)
echo [Run] Starting Bridge Server on ports 3000 and 8080...
start cmd /k "%SERVER_CMD%"

echo [Run] Web UI is available at http://localhost:3000
echo [Run] Please open mGBA, load pokeemerald.gba, and attach tools/p2_bridge/mgba_bridge.lua via Tools -^> Scripting.
pause
