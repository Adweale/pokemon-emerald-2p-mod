#!/usr/bin/env python3
import os
import sys
import json
import socket
import asyncio
import hashlib
import base64
from http.server import HTTPServer, SimpleHTTPRequestHandler
import threading

"""
Pokeemerald P2 Bridge Server (Python Fallback Implementation)
Serves Web UI on http://localhost:3000
Hosts WebSocket / TCP Bridge Server on port 8080
"""

HTTP_PORT = 3000
WS_PORT = 8080
PUBLIC_DIR = os.path.join(os.path.dirname(__file__), 'public')

mgba_writer = None
web_clients = set()
latest_state_json = None

class StaticHttpHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=PUBLIC_DIR, **kwargs)

def run_http_server():
    server_address = ('', HTTP_PORT)
    httpd = HTTPServer(server_address, StaticHttpHandler)
    print(f"[P2 Python Server] Web UI available at http://localhost:{HTTP_PORT}")
    httpd.serve_forever()

def make_ws_frame(message):
    payload = message.encode('utf-8')
    length = len(payload)
    if length <= 125:
        header = bytes([0x81, length])
    elif length <= 65535:
        header = bytes([0x81, 126]) + length.to_bytes(2, 'big')
    else:
        header = bytes([0x81, 127]) + length.to_bytes(8, 'big')
    return header + payload

def parse_ws_frame(data):
    if len(data) < 2:
        return None, 0
    second_byte = data[1]
    is_masked = bool(second_byte & 0x80)
    length = second_byte & 0x7F
    offset = 2

    if length == 126:
        if len(data) < 4:
            return None, 0
        length = int.from_bytes(data[2:4], 'big')
        offset = 4
    elif length == 127:
        if len(data) < 10:
            return None, 0
        length = int.from_bytes(data[2:10], 'big')
        offset = 10

    mask = None
    if is_masked:
        if len(data) < offset + 4:
            return None, 0
        mask = data[offset:offset+4]
        offset += 4

    if len(data) < offset + length:
        return None, 0

    raw_payload = data[offset:offset+length]
    if is_masked and mask:
        unmasked = bytearray(len(raw_payload))
        for i in range(len(raw_payload)):
            unmasked[i] = raw_payload[i] ^ mask[i % 4]
        raw_payload = bytes(unmasked)

    return raw_payload.decode('utf-8', errors='ignore'), offset + length

async def broadcast_state(json_str):
    global web_clients
    if not web_clients:
        return
    frame = make_ws_frame(json_str)
    disconnected = set()
    for writer in web_clients:
        try:
            writer.write(frame)
            await writer.drain()
        except Exception:
            disconnected.add(writer)
    for writer in disconnected:
        web_clients.discard(writer)

async def handle_client(reader, writer):
    global mgba_writer, web_clients, latest_state_json
    is_ws = False
    buffer = bytearray()

    try:
        while True:
            chunk = await reader.read(2048)
            if not chunk:
                break
            buffer.extend(chunk)

            if not is_ws and b"Sec-WebSocket-Key" in buffer:
                is_ws = True
                header_text = buffer.decode('utf-8', errors='ignore')
                key_line = [l for l in header_text.split('\r\n') if l.lower().startswith('sec-websocket-key')]
                if key_line:
                    ws_key = key_line[0].split(':')[1].strip()
                    accept_raw = ws_key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
                    accept_key = base64.b64encode(hashlib.sha1(accept_raw.encode('utf-8')).digest()).decode('utf-8')
                    
                    response = (
                        "HTTP/1.1 101 Switching Protocols\r\n"
                        "Upgrade: websocket\r\n"
                        "Connection: Upgrade\r\n"
                        f"Sec-WebSocket-Accept: {accept_key}\r\n\r\n"
                    )
                    writer.write(response.encode('utf-8'))
                    await writer.drain()
                    web_clients.add(writer)
                    print("[P2 Python Server] Web Browser WebSocket connected.")

                    if latest_state_json:
                        writer.write(make_ws_frame(latest_state_json))
                        await writer.drain()

                    buffer.clear()
                    continue

            if is_ws:
                while len(buffer) > 0:
                    msg, consumed = parse_ws_frame(buffer)
                    if consumed == 0:
                        break
                    buffer = buffer[consumed:]
                    if msg:
                        try:
                            data = json.loads(msg)
                            if mgba_writer:
                                mgba_writer.write((json.dumps(data) + '\n').encode('utf-8'))
                                await mgba_writer.drain()
                                print(f"[P2 Python Server] Relayed action to mGBA: {data}")
                        except Exception as e:
                            print(f"[P2 Python Server] Error parsing WS message: {e}")
            else:
                mgba_writer = writer
                lines = buffer.decode('utf-8', errors='ignore').split('\n')
                buffer = bytearray(lines[-1].encode('utf-8'))

                for line in lines[:-1]:
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        parsed = json.loads(line)
                        if parsed.get('type') == 'state':
                            latest_state_json = line
                            await broadcast_state(line)
                    except Exception:
                        pass
    except Exception as e:
        pass
    finally:
        if is_ws:
            web_clients.discard(writer)
            print("[P2 Python Server] Web Browser WS disconnected.")
        if mgba_writer == writer:
            mgba_writer = None
            print("[P2 Python Server] mGBA Lua Bridge disconnected.")

async def main_async():
    server = await asyncio.start_server(handle_client, '0.0.0.0', WS_PORT)
    print(f"[P2 Python Server] WebSocket & TCP Bridge listening on port {WS_PORT}")
    async with server:
        await server.serve_forever()

if __name__ == '__main__':
    t = threading.Thread(target=run_http_server, daemon=True)
    t.start()
    try:
        asyncio.run(main_async())
    except KeyboardInterrupt:
        print("\n[P2 Python Server] Shutting down.")
