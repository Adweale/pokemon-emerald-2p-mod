@echo off
TITLE Pokemon Emerald 2P Mod (Revamped) Launcher
echo === Pokemon Emerald 2P Mod (Revamped) ===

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

echo [Error] Neither Node.js nor Python was found in PATH.
pause
exit /b 1

:START_SERVER
if exist pokeemerald.map (
    where python >nul 2>&1 && (
        echo [Run] Exporting memory symbols...
        python tools/p2_bridge/export_symbols.py
    )
) else if exist pokeemerald_modern.map (
    where python >nul 2>&1 && (
        echo [Run] Exporting memory symbols...
        python tools/p2_bridge/export_symbols.py
    )
)

echo [Run] Starting Bridge Server on ports 3000 and 8080...
start cmd /k "%SERVER_CMD%"

echo [Run] Web UI is available at http://localhost:3000
echo [Run] Open mGBA, load pokeemerald.gba, and load tools/p2_bridge/mgba_bridge.lua via Tools -^> Scripting.
pause
