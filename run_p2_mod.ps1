<#
.SYNOPSIS
    Pokeemerald Browser-Controlled Player 2 Mod Launcher (PowerShell)
#>

Write-Host "=== Pokeemerald Browser-Controlled Player 2 Mod ===" -ForegroundColor Cyan

# 1. Check Node.js or Python
$nodePath = Get-Command node -ErrorAction SilentlyContinue
$pythonPath = Get-Command python -ErrorAction SilentlyContinue

$serverCmd = ""
if ($nodePath) {
    $serverCmd = "node tools/p2_bridge/server/server.js"
    Write-Host "[Run] Using Node.js server." -ForegroundColor Green
} elseif ($pythonPath) {
    $serverCmd = "python tools/p2_bridge/server/server.py"
    Write-Host "[Run] Using Python server fallback." -ForegroundColor Yellow
} else {
    Write-Host "[Error] Neither Node.js nor Python was found in your PATH. Please install Node.js or Python." -ForegroundColor Red
    Read-Host "Press Enter to exit"
    exit 1
}

# 2. Export symbols if map exists
if (Test-Path "pokeemerald.map") {
    Write-Host "[Run] Exporting memory symbols..." -ForegroundColor Cyan
    python tools/p2_bridge/export_symbols.py
}

# 3. Start Server in new window
Write-Host "[Run] Starting Bridge Server on ports 3000 and 8080..." -ForegroundColor Cyan
Start-Process cmd -ArgumentList "/k $serverCmd"

Write-Host "[Run] Web UI is available at http://localhost:3000" -ForegroundColor Green
Write-Host "[Run] Please open mGBA, load pokeemerald.gba, and attach tools/p2_bridge/mgba_bridge.lua via Tools -> Scripting." -ForegroundColor Green
Read-Host "Press Enter to close launcher"
