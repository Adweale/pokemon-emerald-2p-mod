#!/usr/bin/env bash
# =============================================================================
# run_p2_mod.sh - Terminal Launch Script for Pokeemerald Browser-Controlled P2 Mod
# =============================================================================

echo "=== Pokeemerald Browser-Controlled Player 2 Mod ==="

# 1. Export symbols from map file if available
if [ -f "pokeemerald.map" ]; then
    echo "[Run] Exporting memory symbols..."
    python3 tools/p2_bridge/export_symbols.py
fi

# 2. Start Web & WebSocket Server in background
echo "[Run] Starting Node.js Bridge Server on port 3000 & 8080..."
if [ -f "tools/p2_bridge/server/server.js" ]; then
    node tools/p2_bridge/server/server.js &
    SERVER_PID=$!
else
    echo "[Run] Error: server.js not found!"
    exit 1
fi

echo "[Run] Server running (PID $SERVER_PID)."
echo "[Run] Open http://localhost:3000 in your web browser for the P2 Opponent POV panel."
echo "[Run] Now launching mGBA with the Lua bridge script..."

# 3. Launch mGBA with Lua bridge script attached
if command -v mgba-qt &> /dev/null; then
    mgba-qt tools/p2_bridge/mgba_bridge.lua pokeemerald.gba
elif command -v mgba &> /dev/null; then
    mgba tools/p2_bridge/mgba_bridge.lua pokeemerald.gba
else
    echo "[Run] Warning: mGBA executable not found in PATH. Please open mGBA manually, load pokeemerald.gba, and attach tools/p2_bridge/mgba_bridge.lua via Tools -> Scripting."
fi

# Cleanup on exit
trap "kill $SERVER_PID 2>/dev/null" EXIT
