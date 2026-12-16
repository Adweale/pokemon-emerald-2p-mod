# Pokemon Emerald 2P Mod

A browser-controlled **Player 2** multiplayer bridge for the GBA game Pokémon Emerald running on the [pokeemerald](https://github.com/pret/pokeemerald) decompilation through the **mGBA** emulator—plus a built-in **Offline Battle Preview Simulator** so you can test singles, doubles, forced switches, bag items, and reconnect recovery directly in the browser without mGBA.

Player 1 plays on the emulator with a keyboard or controller. Player 2 controls the opposing trainer's team from any web browser (`http://localhost:3000`): picking moves, switching Pokémon, using bag items on active or bench members, inspecting the full party, and reading the live battle log. No ROM is included—you must build it from source.

> Pokémon is a trademark of Nintendo / Game Freak / Creatures Inc. This project is a fan-made mod of a decompiled game and is not affiliated with or endorsed by them.

---

## How It Works

```text
┌──────────────┐   TCP :8080   ┌───────────────────────┐   WS :8080    ┌─────────────────────┐
│ mGBA + ROM   │◄─────────────►│ Relay (server.js / py)│◄─────────────►│ Browser P2 Client   │
│ (C Bridge)   │  NDJSON RAM   │ Static UI on :3000    │  JSON State   │ + Offline Simulator │
└──────┬───────┘               └───────────────────────┘               └─────────────────────┘
       │
  mgba_bridge.lua (runs inside mGBA, reads/writes EWRAM):
    - reads the 624-byte P2BattleState struct (gP2StateBuffer) and streams NDJSON
    - writes P2 actions into gP2ActionBuffer and clears gP2WaitingForInput
```

The C code inside the ROM (`src/p2_bridge.c`) populates a shared 624-byte EWRAM state struct on every Player 2 decision. The mGBA Lua script (`mgba_bridge.lua`) polls that struct, sends framed NDJSON state snapshots to a Node.js or Python relay server, and writes Player 2's actions back into GBA RAM.

---

## Features

* **Live battle log** — Streams every battle message from both sides with turn headers, damage-percent supplements, and status narration. Exports `lastMoveAttacker` and `lastMoveTarget` from GBA RAM so double-battle logs show accurate targets even on cross-targets and mirror matches.
* **Move control & targeting** — Pick moves directly from the browser; double battles automatically prompt for targets (`P1 LEFT` / `P1 RIGHT`).
* **Switching & forced replacements** — Switch to any healthy bench Pokémon; fainted/forced-out prompts automatically open the party picker until a valid replacement is selected.
* **Bag items** — Potions, status cures, revives, Full Restores, and PP restorers usable on active or bench members, with in-browser validation matching Gen 3 battle rules.
* **Full party inspection** — Inspect stats, level, gender, HP, and full movesets (type, base power, accuracy, PP) resolved locally from an embedded 354-move Gen 3 table.
* **Clean forfeit & battle-end detection** — Forfeit awards Player 1 the win cleanly; battle outcomes read `gBattleOutcome` directly (player-name-agnostic).
* **Hardened dual-runtime relays** — Full protocol parity between Node.js (`server.js`) and Python (`server.py`), featuring 64 KB byte-indexed NDJSON framing, strict `public/` path confinement, stale-tab eviction, and half-open socket cleanup.
* **Reconnect & save-state safe** — Mid-turn browser refreshes trigger an explicit `pollRequested` resync; `actionSeq` (`1..255`, skipping `0`) prevents stale input replay; `msgSequenceId` recovers automatically after ROM resets or save-state loads.
* **Offline Battle Preview Simulator** — Built-in Vite + React test harness to validate singles, doubles, forced switches, bag items, and watchdog drop recovery without launching mGBA.

---

## Requirements

| Tool | Purpose | Notes |
| :--- | :--- | :--- |
| [pokeemerald](https://github.com/pret/pokeemerald) | ROM source | Both classic (`make`) and modern (`make modern`) builds supported |
| [devkitARM](https://devkitpro.org/) | GBA build toolchain | `dkp-pacman -S gba-dev` |
| [mGBA](https://mgba.io/) | Emulator with Lua scripting | 0.10.x+; auto-detects `socket.connect` API shape |
| [Node.js](https://nodejs.org/) or Python 3 | Relay server & web UI | `server.js` and `server.py` share 100% protocol parity |

---

## Quick Start (ROM + mGBA)

### 1. Build a clean baseline ROM
```bash
git clone [https://github.com/pret/pokeemerald.git](https://github.com/pret/pokeemerald.git)
cd pokeemerald
make -j8          # classic build -> pokeemerald.gba
make modern -j8   # optional modern build -> pokeemerald_modern.gba
```

### 2. Apply the mod and unified patch
Copy `include/p2_bridge.h`, `src/p2_bridge.c`, and `tools/p2_bridge/` into your `pokeemerald` checkout, then apply `p2_bridge.patch` (see `PATCH_p2_bridge.txt` for per-hunk rationale) and rebuild:
```bash
git apply p2_bridge.patch
make -j8
```
Expected link report: EWRAM ~95%, IWRAM ~94%, ROM ~14.9 MB / 32 MB.

### 3. Export EWRAM symbol addresses
Regenerate the EWRAM symbol table from your compiled `.map` file so the Lua bridge reads the exact addresses of `gP2WaitingForInput`, `gP2ModeEnabled`, `gP2StateBuffer`, and `gP2ActionBuffer`:
```bash
python3 tools/p2_bridge/export_symbols.py pokeemerald.map
```

### 4. Launch the relay server and mGBA
Run the platform launcher (supports Node.js with automatic Python fallback):
* **Linux / macOS:** `./run_p2_mod.sh`
* **Windows:** `run_p2_mod.bat` or `run_p2_mod.ps1`

Or start manually:
1. Start the relay (`node tools/p2_bridge/server/server.js` or `python3 tools/p2_bridge/server/server.py`).
2. Load `pokeemerald.gba` in mGBA, then go to **Tools → Scripts → Load Script** and select `tools/p2_bridge/mgba_bridge.lua`.
3. Open `http://localhost:3000` in your browser and start any trainer battle.

---

## Offline Interactive Preview (No mGBA Required)

Test Singles, Doubles cross-targeting and mirror matches, Forced Switches, Bag/Status cures, and Watchdog drop recovery directly in the browser:
```bash
npm install
npm run dev
```
Open `http://localhost:3000` to run the offline simulator or switch to Live Relay mode (`ws://<host>:8080`).

---

## Playing Guide

* **Moves take two clicks** (GBA battle engine behavior): the first click answers the "choose action" prompt and the second answers "choose move." In double battles, each active Pokémon is prompted in sequence.
* **Fainted / forced switches:** The party drawer opens automatically until a valid living bench member is selected.
* **Bag items:** Healing, status, revive, and PP items open a target selector with invalid targets greyed out; duplicate bag slots resolve to the first live copy.
* **Refreshing & multiple tabs:** Refreshing safely resyncs the current battle snapshot; opening a newer tab automatically disconnects stale tabs.

---

## Architecture & EWRAM Layout

```text
p2_bridge.patch                  - unified diff for pokeemerald battle engine hooks
PATCH_p2_bridge.txt              - detailed hunk notes and rationale
include/p2_bridge.h              - P2BattleState (624 bytes) & P2ActionResponse (8 bytes)
src/p2_bridge.c                  - state capture, message streaming, item/forfeit hooks
tools/p2_bridge/mgba_bridge.lua  - mGBA RAM bridge, pollRequested resync, diagnostics
tools/p2_bridge/export_symbols.py- extracts EWRAM addresses from pokeemerald.map
tools/p2_bridge/symbols.json     - active build symbol map
tools/p2_bridge/server/server.js - hardened Node.js TCP/WS relay + static UI host
tools/p2_bridge/server/server.py - full-parity Python TCP/WS relay + static UI host
tools/p2_bridge/server/public/   - live P2 browser client
src/                             - Vite + React offline battle simulator
```

Key offsets within `P2BattleState` (`gP2StateBuffer`, 624 bytes):
* `o+0..71`: Active battler 1 state (`p2MonIndex`, status, species, HP, moves, PP, party HP/species, P1 state, turn count, levels, genders)
* `o+72..213`: `lastMessage[128]`, `msgSequenceId`, `availableItems[4]`, `battleEnded`, `itemTargetSlot`, `isDoubleBattle`, `forceSwitch`
* `o+214..259`: Double-battle partner blocks (`mon2` species, HP, moves, PP, status, levels, genders, `p1BattlerId`/`p1BattlerId2`)
* `o+260..619`: `partyData[6]` × 60 bytes (full per-member stats and moveset inspection)
* `o+620..623`: `lastMoveAttacker` (`o+620`), `lastMoveTarget` (`o+621`), compiler-safe padding

`P2ActionResponse` (`gP2ActionBuffer`, 8 bytes): `actionType` (`0` move / `1` switch / `2` item / `3` forfeit), `actionIndex`, `targetPartyIndex` (`0xFF` = active), `moveTarget` (`0xFF` = auto), `itemId`, `actionSeq` (`1..255`).

---

## Troubleshooting

| Symptom | Cause & Fix |
| :--- | :--- |
| Game frozen on P2's turn while browser shows `ACTION SENT` | Reload `mgba_bridge.lua` in mGBA (**Tools → Scripts → Load Script**) and check the relay log for `actionApplied` or `luaError`. |
| mGBA console prints `no gP2WaitingForInput signal seen` | ROM was not built with the patch, or `symbols.json` is stale—re-run `export_symbols.py pokeemerald.map`. |
| Browser stuck on `SYNCING STATE...` | Restart the relay server and reload `mgba_bridge.lua` to re-establish the TCP socket. |
| `EWRAM: ... % > 100` link error | EWRAM budget exceeded—keep custom additions to `src/p2_bridge.c` minimal. |
| mGBA cannot connect to relay | Ensure the relay server is running on port `8080`; the Lua bridge retries every second automatically. |

---

## License

Licensed under the **GNU General Public License v3.0** — see [LICENSE](LICENSE).
The unmodified `pret/pokeemerald` decompilation is licensed under the MIT License by its contributors. Original game assets remain the property of their respective owners.
