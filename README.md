# Pokemon Emerald 2P Mod — Revamped

A revamped, stabilized browser-controlled **Player 2** bridge for the GBA game Pokémon Emerald running on the [pokeemerald](https://github.com/pret/pokeemerald) decompilation through the **mGBA** emulator—plus a built-in **Offline Battle Preview Simulator** so you can test singles, doubles, forced switches, bag items, and reconnect/watchdog recovery directly in the browser without mGBA.

> Pokémon is a trademark of Nintendo / Game Freak / Creatures Inc. This project is a fan-made mod of a decompiled game and is not affiliated with or endorsed by them.

---

## What Was Fixed in the Revamp

1. **Reconstructed Full 624-Byte C Bridge & Unified Engine Patch**
   - Synced `include/p2_bridge.h` and `src/p2_bridge.c` to the full 624-byte EWRAM layout (status strings, doubles partner blocks, `forceSwitch`, 6×60-byte `partyData`, bench item validation, and explicit compiler-safe padding for both `make` and `make modern`).
   - Added a clean unified diff (`p2_bridge.patch`) covering all `pokeemerald` engine hooks (`battle_controller_opponent.c`, `battle_main.c`, `battle_message.c`, `battle_script_commands.c`, `battle_scripts_1.s`, `battle_scripts.h`, `battle_string_ids.h`).
   - Fixed player-name-agnostic battle-end detection (`gBattleOutcome` + outcome banner markers instead of hardcoding `"Player"`).
   - Exported real `lastMoveAttacker` (`o+620`) and `lastMoveTarget` (`o+621`) from GBA RAM so double-battle logs show true targets even on cross-targets and mirror matches.
2. **Hardened Node.js & Full-Parity Python Relay Servers**
   - Replaced the 512-byte TCP buffer wipe with 64 KB byte-indexed NDJSON framing so fragmented `partyData` snapshots are never dropped.
   - Enforced strict `public/` directory path confinement and safe URL decoding (`400`/`403` on bad paths) in both `server.js` and `server.py`.
   - Replaced stale half-open mGBA sockets cleanly on reconnect.
   - Upgraded `server.py` to 100% protocol parity with `server.js` (mGBA status broadcasts, stale-tab eviction, `replayed: true` tagging, Lua `poll` trigger, and `actionApplied` ACK relay).
3. **mGBA Lua & Browser UI Reliability**
   - Added an explicit `pollRequested` flag in `mgba_bridge.lua` so browser reloads mid-turn (`waiting == 0`) never stall on `"SYNCING STATE..."`.
   - Fixed `actionSeq` wrap-around (`1..255`, skipping `0`).
   - Hardened the browser watchdog so it only clears on `actionApplied` or a fresh non-replayed `state` (never on `mgbaConnected: false`), handles offline clicks without locking controls, and re-arms the party picker cleanly during `forceSwitch`.
   - Fixed `msgSequenceId` reset recovery on ROM reset or save-state loads.
4. **Launchers & Repo Hygiene**
   - Fixed `run_p2_mod.sh` to invoke mGBA with `--script`, support Python fallback, and keep the server running when mGBA is opened manually.
   - Removed the stray `Scripting` Windows redirect artifact.

---

## Architecture

```text
┌──────────────┐   TCP :8080   ┌───────────────────────┐   WS :8080    ┌─────────────────────┐
│ mGBA + ROM   │◄─────────────►│ Relay (server.js / py)│◄─────────────►│ Browser P2 Client   │
│ (C Bridge)   │  NDJSON RAM   │ Static UI on :3000    │  JSON State   │ + Offline Simulator │
└──────────────┘               └───────────────────────┘               └─────────────────────┘
```

---

## Quick Start (ROM + mGBA)

1. Copy `include/p2_bridge.h`, `src/p2_bridge.c`, and `tools/p2_bridge/` into your clean `pokeemerald` checkout.
2. Apply `p2_bridge.patch` (see `PATCH_p2_bridge.txt` for historical notes) and build with `make -j8` or `make modern -j8`.
3. Export your build's exact EWRAM symbol addresses:
   ```bash
   python3 tools/p2_bridge/export_symbols.py pokeemerald.map
   ```
4. Start the bridge and mGBA using `./run_p2_mod.sh` (Linux/macOS) or `run_p2_mod.bat` / `run_p2_mod.ps1` (Windows).
5. Open `http://localhost:3000` for Player 2.

---

## Offline Interactive Preview (No mGBA Required)

Run the built-in preview host (Vite + React) to test Singles, Doubles cross-targeting & mirror matches, Forced Switches, Bag & Status Cures, and Watchdog Drop Recovery directly in the browser:

```bash
npm install
npm run dev
```

Open `http://localhost:3000` to use the interactive simulator or switch to Live Relay mode (`ws://<host>:8080`).
