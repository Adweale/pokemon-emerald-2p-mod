# Pokemon Emerald 2P Mod

A browser-controlled **Player 2** for the GBA game Pokemon Emerald, running on the
[pokeemerald](https://github.com/pret/pokeemerald) decompilation through the mGBA emulator.

Player 1 plays on the emulator with a keyboard/controller. Player 2 controls the opposing
trainer's team from a web page (`http://localhost:3000`): picking moves, switching
Pokemon, using bag items on the active mon or bench members, inspecting the full party,
and watching the battle log live. No real Pokémon ROM is included - you must build the ROM
from source.

> Pokemon is a trademark of Nintendo / Game Freak / Creatures Inc. This project is a
> fan-made mod of a decompiled game and is not affiliated with or endorsed by them.

---

## How it works

```
┌──────────────┐   TCP 8080   ┌─────────────────┐   WebSocket 8080   ┌──────────────┐
│ mGBA emulator│◄────────────►│ relay server    │◄──────────────────►│ browser UI   │
│ (GBA ROM)    │              │ (node server.js)│                    │ localhost:3000│
└──────┬───────┘              └─────────────────┘                    └──────────────┘
       │
  mgba_bridge.lua (runs inside mGBA, reads/writes EWRAM):
    - reads the P2BattleState struct (gP2StateBuffer) and broadcasts it as JSON
    - writes P2 actions into gP2ActionBuffer and clears gP2WaitingForInput
```

The C code inside the ROM (`src/p2_bridge.c`) fills a shared EWRAM state struct on every
P2 decision. The mGBA Lua script (`mgba_bridge.lua`) polls that struct, pushes JSON state
to a small Node relay server, and applies the browser's answers back into the ROM's RAM.
The browser is a plain static page served by the same Node process.

## Features

- **Live battle log** - every battle message (both sides) streams to the browser, with
  turn headers, damage-percent supplements, and status-change narration. In double
  battles, move lines carry explicit targets ("The opposing Wingull used Water Gun on
  Seedot!"); spread moves read "on all opponents!", whole-field moves "on the whole
  field!", self moves stay plain.
- **Move control** - click a move button to have the opposing trainer use it.
- **Switching** - send out any healthy bench member.
- **Bag items** - potions, status cures, revives, Full Restores, PP restorers, usable on
  the active mon or any bench member, with in-browser validation matching the game rules.
- **Party inspection** - per-member info modal: stats, nature-agnostic level/gender/HP,
  full moveset with type, base power, accuracy, and PP.
- **Forfeit button** - end the battle, awarding P1 the win cleanly.
- **Reconnect-safe** - page refresh re-syncs via a fresh state poll; stale browser tabs
  are kicked; stale/re-delivered actions are ignored by a freshness counter.

---

## Requirements

| Tool | Purpose | Notes |
|------|---------|-------|
| [pokeemerald](https://github.com/pret/pokeemerald) | ROM source | modern branch (`make modern`) also supported |
| [devkitARM](https://devkitpro.org) | toolchain for building the ROM | `dkp-pacman -S gba-dev` |
| [mGBA](https://mgba.io) | emulator with Lua scripting | 0.10.x works; the Lua bridge auto-detects the `socket.connect` API shape |
| [Node.js](https://nodejs.org) | relay server + web UI | any recent LTS |

---

## Step-by-step setup

### 1. Get the source and toolchain

```bash
git clone https://github.com/pret/pokeemerald.git
# install devkitARM via devkitPro, then in the pokeemerald folder:
#   (Windows: use the devkitPro "MSYS2" shell or set PATH to devkitARM\bin)
make -j8          # classic build -> pokeemerald.gba
make modern -j8   # modern branch -> pokeemerald_modern.gba
```

Both ROMs must build clean **before** applying the mod (so you can tell mod errors apart
from toolchain problems).

### 2. Apply the mod code

Copy the modded files over your fresh checkout. The exact list (paths relative to the
pokeemerald repo root):

```
New files:
  include/p2_bridge.h
  src/p2_bridge.c
  tools/p2_bridge/              (entire folder: Lua bridge, relay server, web UI)

Modified files (they live in the pokeemerald tree):
  data/battle_scripts_1.s
  data/battle_scripts_2.s
  include/battle_scripts.h
  include/constants/battle_string_ids.h
  src/battle_controller_opponent.c
  src/battle_main.c
  src/battle_message.c
  src/battle_script_commands.c
  src/battle_util.c
```

If you keep the `PATCH_p2_bridge.txt` file from this repository alongside the changes,
it documents every hunk and its rationale in detail - it is the authoritative diff
description.

### 3. Build the modded ROM

```bash
make -j8        # -> pokeemerald.gba
make modern -j8 # optional -> pokeemerald_modern.gba
```

Expected link report: EWRAM ~95%, IWRAM ~94%, ROM ~14.9 MB / 32 MB. Any link error is
almost always an EWRAM overflow - keep `src/p2_bridge.c` lean.

### 4. Verify (and possibly update) the symbol addresses

The Lua bridge talks to the ROM through four EWRAM addresses. After any rebuild, verify
they match `tools/p2_bridge/symbols.json`:

```powershell
# Windows PowerShell, in the pokeemerald folder:
$map = Get-Content pokeemerald.map
foreach ($s in @('gP2WaitingForInput','gP2ModeEnabled','gP2StateBuffer','gP2ActionBuffer')) {
    $line = $map | Where-Object { $_ -match "^\s*0x[0-9a-fA-F]+\s+$s$" } | Select-Object -First 1
    if ($line) { Write-Output $line.Trim() }
}
```

Expected (2026-08-14 build):

```
0x0203cf68                gP2WaitingForInput
0x0203cf69                gP2ModeEnabled
0x0203cf6c                gP2StateBuffer
0x0203d1d8                gP2ActionBuffer
```

If any address moved (adding/removing fields in `p2_bridge.h` shifts them), update all
three places:

1. `tools/p2_bridge/symbols.json`
2. the `SYMBOLS` table at the top of `tools/p2_bridge/mgba_bridge.lua`
3. `DEFAULT_SYMBOLS` in `tools/p2_bridge/export_symbols.py` (used for regeneration)

Then copy the updated files into the pokeemerald tree if you keep a synced copy there.

### 5. Load the Lua bridge in mGBA

1. Open mGBA and load your built `pokeemerald.gba`.
2. **Tools -> Scripts -> Load Script** and select
   `tools/p2_bridge/mgba_bridge.lua`.
3. In the mGBA console you must see:
   - `P2 Bridge: gP2ModeEnabled @ 0x0203CF69 = 1` (the script enables the mode itself;
     the ROM's EWRAM is NOLOAD, so C initializers are never applied)
   - `P2 Bridge Lua script loaded successfully.`
   - `P2 Bridge Lua: Connected to server at 127.0.0.1:8080` (once the server is up)

If you see `gP2ActionBuffer -> 0x0203D1D8` in the console, a
stale `symbols.json` in the script's folder is overriding the defaults - delete it.

### 6. Start the relay server and web UI

```bash
cd tools/p2_bridge/server
node server.js
```

Expected output:

```
[P2 Server] Web UI available at http://localhost:3000
[P2 Server] WebSocket & TCP Bridge listening on port 8080
[P2 Server] mGBA Lua Bridge identified on TCP.
```

Port `3000` is the web UI, port `8080` is the bridge (TCP for mGBA, WebSocket for the
browser). Start the server before (or after) the Lua script - the Lua retries every
second until it connects.

### 7. Play

1. Open **http://localhost:3000** in a browser.
2. In mGBA, start any trainer battle (wild battles don't use P2 mode).
3. On the opponent's turn the page unlocks with **"YOUR TURN - SELECT AN ACTION!"** -
   pick a move, switch, open the bag, or forfeit.
4. Player 1 plays normally on the emulator.

---

## Playing guide

- **Moves take two clicks** (engine behavior, not a bug): the first click answers the
  "choose action" prompt, the browser re-locks and then unlocks again for the "choose
  move" prompt - click the same move once more and the battle proceeds. In **double
  battles** each of your two mons is prompted in turn, so a full double turn is four
  clicks; move clicks open a target chooser (P1 LEFT / P1 RIGHT - a single living
  target fires immediately).
- **Fainted / forced-out mon**: the party drawer opens automatically with
  "YOUR POKEMON FAINTED - CHOOSE A REPLACEMENT" - pick any living member; moves, bag
  and forfeit are locked until you do. When no replacement exists (e.g. a double
  battle where both of your mons are already out), no prompt appears and the battle
  continues with the remaining mon.
- **Bag items**: opening the bag shows the opponent trainer's live bag. Heal/cure/revive/
  PP items open a target selector (active mon first, then bench members; invalid targets
  are greyed out). Everything else (X items, Guard Spec, Rare Candy) is used directly on
  the active mon. Duplicate items (e.g. 2x Full Restore) each resolve to their first
  live bag slot, so every copy works until it is consumed.
- **Party drawer** (`ℹ` button): full stats, HP, moves with type/power/accuracy/PP.
  Move names resolve locally from the embedded 354-move Gen 3 table (no PokeAPI
  needed); if a member ever shows "Move #<big number>", the mGBA Lua script is
  stale (old partyData offsets) - reload it.
- **Forfeit** (`FORFEIT` button) awards P1 the win and prints
  "Player 2 has forfeited the battle!" in both the game and the log.
- **Refreshing the page** mid-battle is safe: the server replays the last snapshot
  (controls stay locked during "SYNCING STATE...") then polls the Lua for a fresh one.
- **Multiple browser tabs**: only the newest tab is authoritative; older tabs are
  disconnected automatically.

---

## Architecture / file layout

```
PATCH_p2_bridge.txt              - authoritative diff description (every hunk + rationale)
include/p2_bridge.h              - P2BattleState (620 bytes), P2ActionResponse, constants
src/p2_bridge.c                  - state capture, message streaming, item/forfeit logic
src/battle_controller_opponent.c - P2 polling controllers + action freshness guard
src/battle_message.c             - capture hook on every displayed battle string
src/battle_main.c                - action receive path support (items, forfeit win)
src/battle_script_commands.c     - Cmd_useitemonopponent bench branch
src/battle_util.c                - bench item script selection
data/battle_scripts_*.s          - P2 bench-item and forfeit battle scripts
tools/p2_bridge/mgba_bridge.lua  - mGBA-side bridge: state reads, action writes, diagnostics
tools/p2_bridge/symbols.json     - EWRAM addresses for the current build
tools/p2_bridge/export_symbols.py- regenerates symbols from pokeemerald.map
tools/p2_bridge/server/server.js - relay server (TCP + WebSocket, static UI on :3000)
tools/p2_bridge/server/public/   - the web UI (app.js, index.html, style.css)
```

Key EWRAM structs (offsets within `P2BattleState`, size 620):

```
o+0   p2MonIndex            o+67  turnCount
o+1   p2StatusCond [5]      o+68  p1Level          o+69  p2Level
o+6   p2MonSpecies          o+70  p1Gender         o+71  p2Gender
o+8   p2MonCurrentHP        o+72  lastMessage[128]
o+10  p2MonMaxHP            o+200 msgSequenceId (u16)
o+12  p2Moves[4]  o+20 p2PP[4]   o+202 availableItems[4]
o+24  p2PartyMaxHP[6]       o+210 battleEnded
o+30  p2PartyHP[6]          o+211 itemTargetSlot
o+42  p1MonSpecies          o+212 isDoubleBattle   o+213 forceSwitch
o+43  p1StatusCond [5]      o+214 p2MonIndex2      o+215 p2StatusCond2[7]
o+48  p1MonCurrentHP  o+50 p1MonMaxHP              o+222 p2MonSpecies2
o+52  p2PartySpeciesFull[6] o+64 p1MonSpeciesFull  o+224/226 p2MonCurrentHP2/MaxHP2
o+66  p1PartyAlive          o+228 p2Moves2[4]      o+236 p2PP2[4]
                            o+240 p2Level2         o+241 p2Gender2
                            o+242 p1MonSpecies2    o+244/246 p1MonCurrentHP2/MaxHP2
                            o+248 p1StatusCond2[7] o+255 p1Level2  o+256 p1Gender2
                            o+257 p1BattlerId      o+258 p1BattlerId2
                            o+260 partyData[6] x 60 bytes (full member inspection)
```

The mon1 blocks always describe the WAITING battler (whose moves the grid shows); the
mon2 blocks are the partner on each side in double battles (zeroed/0xFF in singles).

`P2ActionResponse` (gP2ActionBuffer, 8 bytes): `actionType` (0 move / 1 switch / 2 item /
3 forfeit), `actionIndex` (slot), `targetPartyIndex` (0xFF = active), `moveTarget`
(move target battler id 0/2 in doubles; 0xFF = auto), `itemId` (u16), `actionSeq`
(rolling freshness counter - the controller re-arms the prompt instead of replaying a
stale answer).

---

## Troubleshooting

| Symptom | Cause / fix |
|---------|-------------|
| Game frozen on P2's turn; browser shows "ACTION SENT" and nothing happens | The Lua script in mGBA is not applying actions. Reload it (Tools -> Scripts -> Load Script). The server log must show `From Lua: {"type":"actionApplied",...}` after every "Sending action" line - if it shows `{"type":"luaError",...}` instead, paste that line when reporting bugs. |
| mGBA console shows `no gP2WaitingForInput signal seen` | The ROM is not the modded build, or symbols.json addresses don't match the build (see step 4). |
| Browser says `SYNCING STATE...` forever | Normal right after a refresh until the Lua poll returns; if permanent, restart the server and reload the Lua script. |
| Opponent keeps using the same move / P1 gets P2's choice | Stale-action replay. Fixed by the `actionSeq` freshness guard - make sure both the ROM (C code) and the Lua script are the current versions. |
| Item used on the active mon does nothing / HP desync | Old build without the active-slot reclassification (browser now sends `targetPartyIndex: 0xFF` for the active mon and the C bridge treats the active slot as active). |
| Duplicate bag item (e.g. 2x Full Restore) never works | Old browser build - the card resolved against the deduped list and always hit the consumed slot 0. Update `app.js` (it now uses `state.availableItems.indexOf`). |
| Double battle: partner card missing / moves of the wrong mon shown | Old build mismatch - the browser needs the doubles state fields (isDoubleBattle, mon2 blocks) from the Lua script and the ROM together. |
| `EWRAM: ... % > 100` link error | Struct grew too big - shrink `P2BattleState` or remove something. |
| mGBA can't connect to the server | Start `node server.js` first; the Lua retries every ~1 second. |

---

## License

This project is licensed under the **GNU General Public License v3.0** - see
[LICENSE](LICENSE).

The unmodified pokeemerald decompilation is licensed under the MIT license by its
contributors (https://github.com/pret/pokeemerald). This mod is an independent work
distributed under GPL-3.0; the original game assets remain the property of their
respective owners.
