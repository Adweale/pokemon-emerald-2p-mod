#!/usr/bin/env python3
"""
export_symbols.py
Extracts EWRAM symbol addresses for the Pokemon Emerald 2P Mod from pokeemerald
build artifacts (.map / .sym) and writes tools/p2_bridge/symbols.json.

Usage:
  python3 tools/p2_bridge/export_symbols.py [optional_path_to_map_file]
"""

import json
import os
import re
import sys

SYMBOLS_TO_FIND = [
    "gP2WaitingForInput",
    "gP2ModeEnabled",
    "gP2StateBuffer",
    "gP2ActionBuffer",
]

# Default EWRAM addresses for the revamped 624-byte P2BattleState build.
DEFAULT_SYMBOLS = {
    "gP2WaitingForInput": "0x0203CF68",
    "gP2ModeEnabled": "0x0203CF69",
    "gP2StateBuffer": "0x0203CF6C",
    "gP2ActionBuffer": "0x0203D1DC",
}


def parse_map_file(map_path: str) -> dict:
    symbols = {}
    if not os.path.exists(map_path):
        return symbols
    with open(map_path, "r", encoding="utf-8", errors="ignore") as f:
        for line in f:
            for sym in SYMBOLS_TO_FIND:
                if sym in line:
                    match = re.search(r"(0x[0-9a-fA-F]+)\s+" + re.escape(sym) + r"\b", line)
                    if not match:
                        match = re.search(r"\b" + re.escape(sym) + r"\s*=\s*(0x[0-9a-fA-F]+)", line)
                    if match:
                        addr = int(match.group(1), 16)
                        symbols[sym] = f"0x{addr:08X}"
    return symbols


def main() -> None:
    root_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
    out_dir = os.path.dirname(os.path.abspath(__file__))
    out_file = os.path.join(out_dir, "symbols.json")

    candidates = []
    if len(sys.argv) > 1:
        candidates.append(sys.argv[1])
    candidates.extend([
        os.path.join(root_dir, "pokeemerald.map"),
        os.path.join(root_dir, "pokeemerald_modern.map"),
        os.path.join(root_dir, "pokeemerald.sym"),
        "pokeemerald.map",
        "pokeemerald_modern.map",
    ])

    found_symbols = {}
    for mf in candidates:
        if os.path.exists(mf):
            print(f"[export_symbols] Parsing map file: {mf}")
            found_symbols.update(parse_map_file(mf))
            if len(found_symbols) == len(SYMBOLS_TO_FIND):
                break

    final_symbols = {}
    missing = []
    for sym in SYMBOLS_TO_FIND:
        if sym in found_symbols:
            final_symbols[sym] = found_symbols[sym]
        else:
            final_symbols[sym] = DEFAULT_SYMBOLS[sym]
            missing.append(sym)

    with open(out_file, "w", encoding="utf-8") as f:
        json.dump(final_symbols, f, indent=2)
        f.write("\n")

    print(f"[export_symbols] Symbols exported to {out_file}:")
    for k, v in final_symbols.items():
        tag = " (default fallback)" if k in missing else ""
        print(f"  {k}: {v}{tag}")

    if missing:
        print(
            "[export_symbols] WARNING: Some symbols were not found in a .map file and fell back "
            "to defaults. Rebuild pokeemerald and re-run export_symbols.py with your .map path."
        )


if __name__ == "__main__":
    main()
