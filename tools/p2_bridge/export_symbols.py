#!/usr/bin/env python3
import sys
import os
import re
import json

"""
export_symbols.py
Extracts memory symbol addresses for P2 Bridge from pokeemerald build artifacts (.map, .elf, .sym)
and outputs symbols.json for mgba_bridge.lua and the web bridge server.
"""

SYMBOLS_TO_FIND = [
    "gP2WaitingForInput",
    "gP2StateBuffer",
    "gP2ActionBuffer",
    "gP2ModeEnabled"
]

# Fallback default addresses in EWRAM (from the 2026-08-14 anti-stale-action build; update after rebuilding)
DEFAULT_SYMBOLS = {
    "gP2WaitingForInput": "0x0203CF68",
    "gP2StateBuffer": "0x0203CF6C",
    "gP2ActionBuffer": "0x0203D1A8",
    "gP2ModeEnabled": "0x0203CF69"
}

def parse_map_file(map_path):
    symbols = {}
    if not os.path.exists(map_path):
        return symbols

    with open(map_path, 'r', encoding='utf-8', errors='ignore') as f:
        for line in f:
            for sym in SYMBOLS_TO_FIND:
                if sym in line:
                    # Match patterns like: 0x0203f000 gP2WaitingForInput or 0x000000000203f000 gP2WaitingForInput
                    match = re.search(r'(0x[0-9a-fA-F]+)\s+' + re.escape(sym) + r'\b', line)
                    if not match:
                        match = re.search(r'\b' + re.escape(sym) + r'\s+=\s+(0x[0-9a-fA-F]+)', line)
                    if match:
                        addr_str = match.group(1)
                        # Normalize 64-bit/32-bit hex address to standard 8-digit hex
                        addr = int(addr_str, 16)
                        symbols[sym] = f"0x{addr:08X}"
    return symbols

def main():
    root_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
    out_dir = os.path.dirname(os.path.abspath(__file__))
    out_file = os.path.join(out_dir, "symbols.json")

    map_files = [
        os.path.join(root_dir, "pokeemerald.map"),
        os.path.join(root_dir, "pokeemerald.sym"),
        "pokeemerald.map"
    ]

    found_symbols = {}
    for mf in map_files:
        if os.path.exists(mf):
            print(f"[export_symbols] Parsing map file: {mf}")
            found_symbols.update(parse_map_file(mf))

    # Fill missing symbols from defaults
    final_symbols = {}
    for sym in SYMBOLS_TO_FIND:
        if sym in found_symbols:
            final_symbols[sym] = found_symbols[sym]
        else:
            final_symbols[sym] = DEFAULT_SYMBOLS[sym]

    with open(out_file, 'w', encoding='utf-8') as f:
        json.dump(final_symbols, f, indent=2)

    print(f"[export_symbols] Symbols exported to {out_file}:")
    for k, v in final_symbols.items():
        print(f"  {k}: {v}")

if __name__ == '__main__':
    main()
