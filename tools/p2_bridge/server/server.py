#!/usr/bin/env python3
"""
Pokeemerald P2 Bridge Server (Python Fallback — Full Parity with server.js)
- Serves Browser Client on http://localhost:3000 (confined strictly to public/)
- Hosts Dual WebSocket & TCP Bridge on port 8080

Full parity features:
  1. Strict public/ directory path confinement + safe URL decoding.
  2. 64 KB byte-safe NDJSON framing for mGBA TCP payloads.
  3. Replaces stale half-open mGBA TCP sockets on fresh identify.
  4. Authoritative single browser tab policy (evicts stale tabs).
  5. Broadcasts status (mgbaConnected), tags reconnect replay with replayed:true,
     triggers Lua poll on browser connect, and relays actionApplied ACKs.
"""

import asyncio
import base64
import hashlib
import http.server
import json
import os
import re
import struct
import threading
import urllib.parse

HOST = os.environ.get("P2_HOST", "0.0.0.0")
HTTP_PORT = int(os.environ.get("P2_HTTP_PORT", "3000"))
WS_PORT = int(os.environ.get("P2_WS_PORT", "8080"))
PUBLIC_DIR = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "public"))
MAX_TCP_LINE_BYTES = 65536
MAX_WS_BUFFER_BYTES = 131072

MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
}

mgba_writer = None
web_clients = set()
latest_state_json = None


class ConfinedStaticHandler(http.server.BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        return  # Keep stdout clean for bridge telemetry

    def do_HEAD(self):
        self._serve(send_body=False)

    def do_GET(self):
        self._serve(send_body=True)

    def _serve(self, send_body: bool):
        raw_path = self.path.split("?", 1)[0]
        try:
            decoded = urllib.parse.unquote(raw_path, errors="strict")
        except Exception:
            self.send_error(400, "Bad Request")
            return

        if "\x00" in decoded:
            self.send_error(400, "Bad Request")
            return

        rel = ("index.html" if decoded == "/" else decoded).lstrip("/")
        resolved = os.path.realpath(os.path.join(PUBLIC_DIR, rel))

        if resolved != PUBLIC_DIR and not resolved.startswith(PUBLIC_DIR + os.sep):
            self.send_error(403, "Forbidden")
            return

        if not os.path.isfile(resolved):
            self.send_error(404, "Not Found")
            return

        ext = os.path.splitext(resolved)[1].lower()
        content_type = MIME_TYPES.get(ext, "application/octet-stream")
        try:
            with open(resolved, "rb") as f:
                data = f.read()
        except OSError:
            self.send_error(500, "Internal Server Error")
            return

        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if send_body:
            self.wfile.write(data)


def run_http_server():
    httpd = http.server.ThreadingHTTPServer((HOST, HTTP_PORT), ConfinedStaticHandler)
    print(f"[P2 Python Server] Web UI available at http://localhost:{HTTP_PORT}")
    httpd.serve_forever()


def make_ws_frame(payload, opcode: int = 0x1) -> bytes:
    data = payload if isinstance(payload, (bytes, bytearray)) else payload.encode("utf-8")
    length = len(data)
    if length <= 125:
        header = struct.pack("!BB", 0x80 | opcode, length)
    elif length <= 65535:
        header = struct.pack("!BBH", 0x80 | opcode, 126, length)
    else:
        header = struct.pack("!BBQ", 0x80 | opcode, 127, length)
    return header + bytes(data)


def parse_ws_frames(buf: bytearray):
    frames = []
    offset = 0
    total_len = len(buf)

    while total_len - offset >= 2:
        b0 = buf[offset]
        b1 = buf[offset + 1]
        fin = (b0 & 0x80) != 0
        opcode = b0 & 0x0F
        masked = (b1 & 0x80) != 0
        length = b1 & 0x7F
        header_len = 2

        if length == 126:
            if total_len - offset < 4:
                break
            length = struct.unpack("!H", buf[offset + 2 : offset + 4])[0]
            header_len = 4
        elif length == 127:
            if total_len - offset < 10:
                break
            length = struct.unpack("!Q", buf[offset + 2 : offset + 10])[0]
            header_len = 10

        if length > MAX_WS_BUFFER_BYTES:
            return frames, total_len, "frame_too_large"

        if opcode >= 0x8 and length > 125:
            offset += header_len
            continue

        mask_key = None
        if masked:
            if total_len - offset < header_len + 4:
                break
            mask_key = bytes(buf[offset + header_len : offset + header_len + 4])
            header_len += 4

        frame_total = header_len + length
        if total_len - offset < frame_total:
            break

        payload = bytearray(buf[offset + header_len : offset + frame_total])
        if masked and mask_key:
            for i in range(length):
                payload[i] ^= mask_key[i % 4]

        frames.append((fin, opcode, bytes(payload)))
        offset += frame_total

    return frames, offset, None


def validate_action_payload(parsed):
    if not isinstance(parsed, dict):
        return None
    try:
        action_type = int(parsed.get("actionType"))
        action_index = int(parsed.get("actionIndex"))
    except (TypeError, ValueError):
        return None
    if not (0 <= action_type <= 3) or not (0 <= action_index <= 5):
        return None

    clean = {"actionType": action_type, "actionIndex": action_index}
    if "targetPartyIndex" in parsed:
        try:
            tp = int(parsed["targetPartyIndex"])
            if (0 <= tp <= 5) or tp == 0xFF:
                clean["targetPartyIndex"] = tp
        except (TypeError, ValueError):
            pass
    if "moveTarget" in parsed:
        try:
            mt = int(parsed["moveTarget"])
            if (0 <= mt <= 3) or mt == 0xFF:
                clean["moveTarget"] = mt
        except (TypeError, ValueError):
            pass
    if "itemId" in parsed:
        try:
            item_id = int(parsed["itemId"])
            if 0 <= item_id <= 0xFFFF:
                clean["itemId"] = item_id
        except (TypeError, ValueError):
            pass
    return clean


def build_replayed_state(raw_line: str) -> str:
    try:
        obj = json.loads(raw_line)
        obj["replayed"] = True
        return json.dumps(obj, separators=(",", ":"))
    except Exception:
        return raw_line


async def broadcast_to_web_clients(text: str):
    frame = make_ws_frame(text)
    dead = []
    for ws in list(web_clients):
        try:
            ws.write(frame)
            await ws.drain()
        except Exception:
            dead.append(ws)
    for ws in dead:
        web_clients.discard(ws)


async def broadcast_mgba_status(connected: bool):
    await broadcast_to_web_clients(json.dumps({"type": "status", "mgbaConnected": connected}))


async def send_action_to_gba(parsed):
    global mgba_writer
    valid = validate_action_payload(parsed)
    if not valid:
        return
    line = json.dumps(valid, separators=(",", ":"))
    if mgba_writer and not mgba_writer.is_closing():
        try:
            mgba_writer.write((line + "\n").encode("utf-8"))
            await mgba_writer.drain()
            print(f"[P2 Python Server] Sending action to GBA Lua: {line}")
        except Exception as e:
            print(f"[P2 Python Server] Error writing to mGBA socket: {e}")
            try:
                mgba_writer.close()
            except Exception:
                pass
            mgba_writer = None
            await broadcast_mgba_status(False)
    else:
        print("[P2 Python Server] mGBA socket not connected! Action not delivered.")
        await broadcast_mgba_status(False)


async def handle_ws_text(text: str):
    global mgba_writer
    try:
        parsed = json.loads(text)
    except Exception:
        return
    if "actionType" in parsed and "actionIndex" in parsed:
        await send_action_to_gba(parsed)
    elif parsed.get("type") == "poll":
        if mgba_writer and not mgba_writer.is_closing():
            try:
                mgba_writer.write(b'{"type":"poll","cmd":"state"}\n')
                await mgba_writer.drain()
            except Exception:
                pass


async def handle_client(reader: asyncio.StreamReader, writer: asyncio.StreamWriter):
    global mgba_writer, latest_state_json
    is_ws = False
    buf = bytearray()
    fragment_accum = None

    try:
        while True:
            chunk = await reader.read(4096)
            if not chunk:
                break
            buf.extend(chunk)

            if not is_ws and b"Sec-WebSocket-Key" in buf:
                header_end = buf.find(b"\r\n\r\n")
                if header_end == -1:
                    if len(buf) > 8192:
                        break
                    continue
                req_text = buf[: header_end + 4].decode("utf-8", errors="ignore")
                match = re.search(r"Sec-WebSocket-Key:\s*([^\r\n]+)", req_text, re.IGNORECASE)
                if match:
                    ws_key = match.group(1).strip()
                    accept_raw = ws_key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
                    accept_key = base64.b64encode(
                        hashlib.sha1(accept_raw.encode("utf-8")).digest()
                    ).decode("utf-8")
                    response = (
                        "HTTP/1.1 101 Switching Protocols\r\n"
                        "Upgrade: websocket\r\n"
                        "Connection: Upgrade\r\n"
                        f"Sec-WebSocket-Accept: {accept_key}\r\n\r\n"
                    )
                    writer.write(response.encode("utf-8"))
                    await writer.drain()
                    is_ws = True
                    web_clients.add(writer)
                    print("[P2 Python Server] Web Browser WebSocket connected.")

                    # Authoritative single-tab policy: drop stale tabs
                    for stale in list(web_clients):
                        if stale is not writer:
                            web_clients.discard(stale)
                            try:
                                stale.close()
                            except Exception:
                                pass
                            print("[P2 Python Server] Dropped stale browser tab (authoritative client replaced).")

                    # Send mGBA status
                    writer.write(
                        make_ws_frame(
                            json.dumps(
                                {
                                    "type": "status",
                                    "mgbaConnected": mgba_writer is not None and not mgba_writer.is_closing(),
                                }
                            )
                        )
                    )

                    # Send cached snapshot tagged replayed:true
                    if latest_state_json:
                        writer.write(make_ws_frame(build_replayed_state(latest_state_json)))
                    await writer.drain()

                    # Trigger fresh poll from mGBA Lua
                    if mgba_writer and not mgba_writer.is_closing():
                        try:
                            mgba_writer.write(b'{"type":"poll","cmd":"state"}\n')
                            await mgba_writer.drain()
                        except Exception:
                            pass

                    del buf[: header_end + 4]
                    if not buf:
                        continue

            if is_ws:
                if len(buf) > MAX_WS_BUFFER_BYTES:
                    break
                frames, consumed, err = parse_ws_frames(buf)
                if err:
                    break
                if consumed:
                    del buf[:consumed]
                for fin, opcode, payload in frames:
                    if opcode == 0x9:  # PING
                        writer.write(make_ws_frame(payload, opcode=0xA))
                        await writer.drain()
                    elif opcode == 0xA:  # PONG
                        pass
                    elif opcode == 0x8:  # CLOSE
                        writer.write(make_ws_frame(b"", opcode=0x8))
                        await writer.drain()
                        return
                    elif opcode == 0x0:  # CONT
                        if fragment_accum is not None:
                            fragment_accum.extend(payload)
                            if len(fragment_accum) > MAX_WS_BUFFER_BYTES:
                                return
                            if fin:
                                await handle_ws_text(fragment_accum.decode("utf-8", errors="ignore"))
                                fragment_accum = None
                    elif opcode == 0x1:  # TEXT
                        if fin:
                            await handle_ws_text(payload.decode("utf-8", errors="ignore"))
                        else:
                            fragment_accum = bytearray(payload)
                continue

            # Plain TCP NDJSON from mGBA Lua Bridge
            while True:
                nl = buf.find(b"\n")
                if nl == -1:
                    break
                line = bytes(buf[:nl]).decode("utf-8", errors="ignore").strip()
                del buf[: nl + 1]
                if not line:
                    continue
                try:
                    parsed = json.loads(line)
                except Exception:
                    continue

                msg_type = parsed.get("type")
                if msg_type == "identify" and parsed.get("client") == "mgba":
                    if mgba_writer is not None and mgba_writer is not writer:
                        old_w = mgba_writer
                        mgba_writer = writer
                        try:
                            old_w.close()
                        except Exception:
                            pass
                        print("[P2 Python Server] Replaced stale mGBA TCP socket.")
                    else:
                        mgba_writer = writer
                    print("[P2 Python Server] mGBA Lua Bridge identified on TCP.")
                    await broadcast_mgba_status(True)
                elif msg_type == "state":
                    if mgba_writer is not writer:
                        mgba_writer = writer
                        await broadcast_mgba_status(True)
                    latest_state_json = line
                    await broadcast_to_web_clients(line)
                elif msg_type == "actionApplied":
                    print(f"[P2 Python Server] From Lua: {line}")
                    await broadcast_to_web_clients(line)
                elif "actionType" in parsed and "actionIndex" in parsed:
                    await send_action_to_gba(parsed)
                else:
                    print(f"[P2 Python Server] From Lua: {line}")

            if len(buf) > MAX_TCP_LINE_BYTES:
                print("[P2 Python Server] Dropped oversized incomplete TCP line (>64 KB).")
                buf.clear()
    except Exception:
        pass
    finally:
        if is_ws:
            web_clients.discard(writer)
            print("[P2 Python Server] Web Browser WS disconnected.")
        elif mgba_writer is writer:
            mgba_writer = None
            print("[P2 Python Server] mGBA Lua Bridge disconnected.")
            await broadcast_mgba_status(False)
        try:
            writer.close()
        except Exception:
            pass


async def main_async():
    server = await asyncio.start_server(handle_client, HOST, WS_PORT)
    print(f"[P2 Python Server] WebSocket & TCP Bridge listening on port {WS_PORT}")
    async with server:
        await server.serve_forever()


if __name__ == "__main__":
    http_thread = threading.Thread(target=run_http_server, daemon=True)
    http_thread.start()
    try:
        asyncio.run(main_async())
    except KeyboardInterrupt:
        print("\n[P2 Python Server] Shutting down.")
