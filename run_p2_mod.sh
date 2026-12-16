#!/usr/bin/env bash
# =============================================================================
# run_p2_mod.sh - Launch Script for Pokemon Emerald 2P Mod (Revamped)
# =============================================================================
set -u

echo "=== Pokemon Emerald 2P Mod (Revamped) ==="

# 1. Export memory symbols from .map if available
if [ -f "pokeemerald.map" ] || [ -f "pokeemerald_modern.map" ]; then
    if command -v python3 >/dev/null 2>&1; then
        echo "[Run] Exporting memory symbols..."
        python3 tools/p2_bridge/export_symbols.py
    fi
fi

# 2. Pick Node.js (preferred) or Python 3 fallback
SERVER_CMD=()
if command -v node >/dev/null 2>&1 && [ -f "tools/p2_bridge/server/server.js" ]; then
    SERVER_CMD=(node tools/p2_bridge/server/server.js)
    echo "[Run] Starting Node.js Bridge Server on ports 3000 & 8080..."
elif command -v python3 >/dev/null 2>&1 && [ -f "tools/p2_bridge/server/server.py" ]; then
    SERVER_CMD=(python3 tools/p2_bridge/server/server.py)
    echo "[Run] Starting Python Bridge Server fallback on ports 3000 & 8080..."
else
    echo "[Run] Error: Neither node nor python3 was found in PATH."
    exit 1
fi

"${SERVER_CMD[@]}" &
SERVER_PID=$!

cleanup() {
    kill "$SERVER_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "[Run] Server running (PID $SERVER_PID)."
echo "[Run] Open http://localhost:3000 in your web browser for the P2 Opponent POV panel."

# 3. Launch mGBA with --script if available; otherwise keep the relay server alive
ROM_PATH=""
if [ -f "pokeemerald.gba" ]; then
    ROM_PATH="pokeemerald.gba"
elif [ -f "pokeemerald_modern.gba" ]; then
    ROM_PATH="pokeemerald_modern.gba"
fi

if [ -n "$ROM_PATH" ] && command -v mgba-qt >/dev/null 2>&1; then
    echo "[Run] Launching mGBA-Qt with Lua bridge script..."
    mgba-qt --script tools/p2_bridge/mgba_bridge.lua "$ROM_PATH"
elif [ -n "$ROM_PATH" ] && command -v mgba >/dev/null 2>&1; then
    echo "[Run] Launching mGBA with Lua bridge script..."
    mgba --script tools/p2_bridge/mgba_bridge.lua "$ROM_PATH"
else
    echo "[Run] Open mGBA manually, load your built ROM, and attach tools/p2_bridge/mgba_bridge.lua via Tools -> Scripting."
    echo "[Run] Press Ctrl+C to stop the bridge server."
    wait "$SERVER_PID"
fi
