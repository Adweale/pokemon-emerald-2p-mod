<#
.SYNOPSIS
    Pokemon Emerald 2P Mod (Revamped) Launcher (PowerShell)
#>

Write-Host "=== Pokemon Emerald 2P Mod (Revamped) ===" -ForegroundColor Cyan

$nodePath = Get-Command node -ErrorAction SilentlyContinue
$pythonPath = Get-Command python -ErrorAction SilentlyContinue
if (-not $pythonPath) {
    $pythonPath = Get-Command python3 -ErrorAction SilentlyContinue
}

$serverCmd = ""
if ($nodePath) {
    $serverCmd = "node tools/p2_bridge/server/server.js"
    Write-Host "[Run] Using Node.js bridge server." -ForegroundColor Green
} elseif ($pythonPath) {
    $serverCmd = "$($pythonPath.Source) tools/p2_bridge/server/server.py"
    Write-Host "[Run] Using Python bridge server fallback (full parity)." -ForegroundColor Yellow
} else {
    Write-Host "[Error] Neither Node.js nor Python was found in PATH." -ForegroundColor Red
    Read-Host "Press Enter to exit"
    exit 1
}

if ((Test-Path "pokeemerald.map") -or (Test-Path "pokeemerald_modern.map")) {
    if ($pythonPath) {
        Write-Host "[Run] Exporting memory symbols..." -ForegroundColor Cyan
        & $pythonPath.Source tools/p2_bridge/export_symbols.py
    }
}

Write-Host "[Run] Starting Bridge Server on ports 3000 and 8080..." -ForegroundColor Cyan
Start-Process cmd -ArgumentList "/k $serverCmd"

Write-Host "[Run] Web UI is available at http://localhost:3000" -ForegroundColor Green
Write-Host "[Run] Open mGBA, load pokeemerald.gba, and load tools/p2_bridge/mgba_bridge.lua via Tools -> Scripting." -ForegroundColor Green
Read-Host "Press Enter to close launcher"
