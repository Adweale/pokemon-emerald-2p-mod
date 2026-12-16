const http = require('http');
const fs = require('fs');
const path = require('path');
const net = require('net');
const crypto = require('crypto');

/*
 * Pokeemerald P2 Bridge Server (Node.js — Revamped)
 * - Serves Browser Client on http://localhost:3000 (confined to public/)
 * - Hosts Dual WebSocket & TCP Bridge on port 8080
 *
 * Revamp fixes:
 *   1. Strict path confinement + try/catch around decodeURIComponent.
 *   2. 64 KB byte-safe newline framing (fixes the 512-byte state-fragmentation wipe).
 *   3. Replaces stale half-open mGBA TCP sockets upon fresh identify.
 *   4. JSON-based replayed:true tagging + action payload validation.
 */

const HOST = process.env.P2_HOST || '0.0.0.0';
const HTTP_PORT = parseInt(process.env.P2_HTTP_PORT || '3000', 10);
const WS_PORT = parseInt(process.env.P2_WS_PORT || '8080', 10);
const PUBLIC_DIR = path.resolve(__dirname, 'public');
const MAX_TCP_LINE_BYTES = 65536;
const MAX_WS_BUFFER_BYTES = 131072;

// Active client sockets
let mgbaSocket = null;
const webSockets = new Set();
let latestBattleState = null;

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
};

function serveFile(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method Not Allowed');
        return;
    }

    const rawPath = (req.url || '/').split('?')[0];
    let decodedPath;
    try {
        decodedPath = decodeURIComponent(rawPath);
    } catch (_) {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('400 Bad Request');
        return;
    }

    if (decodedPath.includes('\0')) {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('400 Bad Request');
        return;
    }

    const relativePath = (decodedPath === '/' ? 'index.html' : decodedPath).replace(/^\/+/, '');
    const resolvedPath = path.resolve(PUBLIC_DIR, relativePath);

    // Strict directory confinement boundary check
    if (resolvedPath !== PUBLIC_DIR && !resolvedPath.startsWith(PUBLIC_DIR + path.sep)) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('403 Forbidden');
        return;
    }

    fs.stat(resolvedPath, (statErr, stats) => {
        if (statErr || !stats.isFile()) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('404 Not Found');
            return;
        }

        const ext = path.extname(resolvedPath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';

        fs.readFile(resolvedPath, (readErr, content) => {
            if (readErr) {
                res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('500 Internal Server Error');
                return;
            }
            res.writeHead(200, {
                'Content-Type': contentType,
                'Cache-Control': 'no-cache',
                'X-Content-Type-Options': 'nosniff',
            });
            if (req.method === 'HEAD') {
                res.end();
            } else {
                res.end(content);
            }
        });
    });
}

// 1. HTTP Static Server
const httpServer = http.createServer(serveFile);
httpServer.listen(HTTP_PORT, HOST, () => {
    console.log(`[P2 Server] Web UI available at http://localhost:${HTTP_PORT}`);
});

// RFC 6455 WebSocket Frame Encoder (server -> client, unmasked)
function encodeWSFrame(payload, opcode = 0x1) {
    const data = Buffer.isBuffer(payload) ? payload : Buffer.from(payload, 'utf-8');
    const length = data.length;
    let header;

    if (length <= 125) {
        header = Buffer.alloc(2);
        header[0] = 0x80 | opcode;
        header[1] = length;
    } else if (length <= 65535) {
        header = Buffer.alloc(4);
        header[0] = 0x80 | opcode;
        header[1] = 126;
        header.writeUInt16BE(length, 2);
    } else {
        header = Buffer.alloc(10);
        header[0] = 0x80 | opcode;
        header[1] = 127;
        header.writeBigUInt64BE(BigInt(length), 2);
    }

    return Buffer.concat([header, data]);
}

// RFC 6455 Frame Parser (client -> server, masked)
function parseWSFrames(buffer) {
    const frames = [];
    let offset = 0;

    while (buffer.length - offset >= 2) {
        const b0 = buffer[offset];
        const b1 = buffer[offset + 1];
        const fin = (b0 & 0x80) !== 0;
        const opcode = b0 & 0x0f;
        const masked = (b1 & 0x80) !== 0;
        let len = b1 & 0x7f;
        let headerLen = 2;

        if (len === 126) {
            if (buffer.length - offset < 4) break;
            len = buffer.readUInt16BE(offset + 2);
            headerLen = 4;
        } else if (len === 127) {
            if (buffer.length - offset < 10) break;
            len = Number(buffer.readBigUInt64BE(offset + 2));
            headerLen = 10;
        }

        if (len > MAX_WS_BUFFER_BYTES) {
            return { frames, consumed: buffer.length, error: 'frame_too_large' };
        }

        if (opcode >= 0x8 && len > 125) {
            offset += headerLen;
            continue;
        }

        let maskKey = null;
        if (masked) {
            if (buffer.length - offset < headerLen + 4) break;
            maskKey = buffer.subarray(offset + headerLen, offset + headerLen + 4);
            headerLen += 4;
        }

        const total = headerLen + len;
        if (buffer.length - offset < total) break;

        const payload = Buffer.from(buffer.subarray(offset + headerLen, offset + total));
        if (masked && maskKey) {
            for (let i = 0; i < payload.length; i++) {
                payload[i] ^= maskKey[i % 4];
            }
        }

        frames.push({ fin, opcode, payload });
        offset += total;
    }

    return { frames, consumed: offset, error: null };
}

function broadcastToWebClients(dataString) {
    const frame = encodeWSFrame(dataString);
    for (const ws of webSockets) {
        try {
            ws.write(frame);
        } catch (_) {
            webSockets.delete(ws);
        }
    }
}

function broadcastMgbaStatus(connected) {
    broadcastToWebClients(JSON.stringify({ type: 'status', mgbaConnected: connected }));
}

function validateActionPayload(parsed) {
    if (!parsed || typeof parsed !== 'object') return null;
    const actionType = Number(parsed.actionType);
    const actionIndex = Number(parsed.actionIndex);
    if (!Number.isInteger(actionType) || actionType < 0 || actionType > 3) return null;
    if (!Number.isInteger(actionIndex) || actionIndex < 0 || actionIndex > 5) return null;

    const clean = { actionType, actionIndex };
    if (parsed.targetPartyIndex !== undefined) {
        const tp = Number(parsed.targetPartyIndex);
        if (Number.isInteger(tp) && ((tp >= 0 && tp <= 5) || tp === 0xff)) {
            clean.targetPartyIndex = tp;
        }
    }
    if (parsed.moveTarget !== undefined) {
        const mt = Number(parsed.moveTarget);
        if (Number.isInteger(mt) && ((mt >= 0 && mt <= 3) || mt === 0xff)) {
            clean.moveTarget = mt;
        }
    }
    if (parsed.itemId !== undefined) {
        const itemId = Number(parsed.itemId);
        if (Number.isInteger(itemId) && itemId >= 0 && itemId <= 0xffff) {
            clean.itemId = itemId;
        }
    }
    return clean;
}

function sendActionToGBA(actionObj) {
    const valid = validateActionPayload(actionObj);
    if (!valid) return;
    const line = JSON.stringify(valid);

    if (mgbaSocket && !mgbaSocket.destroyed) {
        try {
            mgbaSocket.write(line + '\n');
            console.log(`[P2 Server] Sending action to GBA Lua: ${line}`);
        } catch (e) {
            console.error('[P2 Server] Error writing to mGBA socket:', e.message);
            try { mgbaSocket.destroy(); } catch (_) {}
            mgbaSocket = null;
            broadcastMgbaStatus(false);
        }
    } else {
        console.warn('[P2 Server] mGBA socket not connected! Action not delivered.');
        broadcastMgbaStatus(false);
    }
}

function buildReplayedState(rawLine) {
    try {
        const obj = JSON.parse(rawLine);
        obj.replayed = true;
        return JSON.stringify(obj);
    } catch (_) {
        return rawLine;
    }
}

// 2. Dual TCP / WebSocket Bridge Server
const WS_OPCODE_CONT = 0x0;
const WS_OPCODE_TEXT = 0x1;
const WS_OPCODE_BINARY = 0x2;
const WS_OPCODE_CLOSE = 0x8;
const WS_OPCODE_PING = 0x9;
const WS_OPCODE_PONG = 0xa;

const bridgeServer = net.createServer((socket) => {
    let isWebSocket = false;
    let buffer = Buffer.alloc(0);
    let fragmentAccum = null;

    socket.on('data', (chunk) => {
        buffer = Buffer.concat([buffer, chunk]);

        // Detect WebSocket upgrade handshake
        if (!isWebSocket && buffer.indexOf('Sec-WebSocket-Key') !== -1) {
            const headerEnd = buffer.indexOf('\r\n\r\n');
            if (headerEnd === -1) {
                if (buffer.length > 8192) socket.destroy();
                return;
            }
            const reqText = buffer.subarray(0, headerEnd + 4).toString('utf-8');
            const keyMatch = reqText.match(/Sec-WebSocket-Key:\s*([^\r\n]+)/i);

            if (keyMatch) {
                const wsKey = keyMatch[1].trim();
                const acceptKey = crypto
                    .createHash('sha1')
                    .update(wsKey + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
                    .digest('base64');

                const handshake =
                    'HTTP/1.1 101 Switching Protocols\r\n' +
                    'Upgrade: websocket\r\n' +
                    'Connection: Upgrade\r\n' +
                    `Sec-WebSocket-Accept: ${acceptKey}\r\n\r\n`;

                socket.write(handshake);
                isWebSocket = true;
                webSockets.add(socket);
                console.log('[P2 Server] Web Browser WebSocket connected.');

                // Authoritative single-tab policy: evict stale tabs
                for (const ws of Array.from(webSockets)) {
                    if (ws !== socket) {
                        webSockets.delete(ws);
                        try { ws.end(); } catch (_) {}
                        console.log('[P2 Server] Dropped stale browser tab (authoritative client replaced).');
                    }
                }

                // Send live mGBA connection status
                socket.write(encodeWSFrame(JSON.stringify({
                    type: 'status',
                    mgbaConnected: mgbaSocket !== null && !mgbaSocket.destroyed,
                })));

                // Replay last state tagged replayed:true (never unlocks controls or logs)
                if (latestBattleState) {
                    socket.write(encodeWSFrame(buildReplayedState(latestBattleState)));
                }

                // Trigger an immediate fresh RAM poll from Lua
                if (mgbaSocket && !mgbaSocket.destroyed) {
                    try {
                        mgbaSocket.write('{"type":"poll","cmd":"state"}\n');
                    } catch (_) {}
                }

                buffer = buffer.subarray(headerEnd + 4);
                if (buffer.length === 0) return;
            }
        }

        // WebSocket frames (browser -> server)
        if (isWebSocket) {
            if (buffer.length > MAX_WS_BUFFER_BYTES) {
                socket.destroy();
                return;
            }
            const { frames, consumed, error } = parseWSFrames(buffer);
            if (error) {
                socket.destroy();
                return;
            }
            buffer = buffer.subarray(consumed);

            for (const frame of frames) {
                switch (frame.opcode) {
                    case WS_OPCODE_PING:
                        socket.write(encodeWSFrame(frame.payload, WS_OPCODE_PONG));
                        break;
                    case WS_OPCODE_PONG:
                        break;
                    case WS_OPCODE_CLOSE:
                        socket.write(encodeWSFrame(Buffer.alloc(0), WS_OPCODE_CLOSE));
                        socket.end();
                        break;
                    case WS_OPCODE_CONT:
                        if (fragmentAccum) {
                            fragmentAccum = Buffer.concat([fragmentAccum, frame.payload]);
                            if (fragmentAccum.length > MAX_WS_BUFFER_BYTES) {
                                fragmentAccum = null;
                                socket.destroy();
                                return;
                            }
                            if (frame.fin) {
                                handleWSText(fragmentAccum.toString('utf-8'));
                                fragmentAccum = null;
                            }
                        }
                        break;
                    case WS_OPCODE_TEXT:
                        if (frame.fin) {
                            handleWSText(frame.payload.toString('utf-8'));
                        } else {
                            fragmentAccum = frame.payload;
                        }
                        break;
                    case WS_OPCODE_BINARY:
                    default:
                        break;
                }
            }
            return;
        }

        // Plain TCP line-delimited NDJSON (mGBA Lua Bridge) — byte-indexed framing
        let newlineIdx;
        while ((newlineIdx = buffer.indexOf(0x0a)) !== -1) {
            const line = buffer.subarray(0, newlineIdx).toString('utf-8').trim();
            buffer = buffer.subarray(newlineIdx + 1);

            if (line.length === 0) continue;

            try {
                const parsed = JSON.parse(line);
                if (parsed.type === 'identify' && parsed.client === 'mgba') {
                    // Replace stale half-open mGBA socket cleanly on reconnect
                    if (mgbaSocket && mgbaSocket !== socket) {
                        const oldSock = mgbaSocket;
                        mgbaSocket = socket;
                        try { oldSock.destroy(); } catch (_) {}
                        console.log('[P2 Server] Replaced stale mGBA TCP socket.');
                    } else {
                        mgbaSocket = socket;
                    }
                    console.log('[P2 Server] mGBA Lua Bridge identified on TCP.');
                    broadcastMgbaStatus(true);
                } else if (parsed.type === 'state') {
                    if (mgbaSocket !== socket) {
                        mgbaSocket = socket;
                        broadcastMgbaStatus(true);
                    }
                    latestBattleState = line;
                    broadcastToWebClients(line);
                } else if (parsed.type === 'actionApplied') {
                    console.log('[P2 Server] From Lua: ' + line);
                    broadcastToWebClients(line);
                } else if (parsed.actionType !== undefined && parsed.actionIndex !== undefined) {
                    sendActionToGBA(parsed);
                } else {
                    console.log('[P2 Server] From Lua: ' + line);
                }
            } catch (_) {
                // Ignore malformed non-JSON lines
            }
        }

        // Cap incomplete line buffer at 64 KB (state payloads with partyData are ~2-4 KB)
        if (buffer.length > MAX_TCP_LINE_BYTES) {
            console.warn('[P2 Server] Dropped oversized incomplete TCP line (>64 KB).');
            buffer = Buffer.alloc(0);
        }
    });

    function handleWSText(text) {
        try {
            const parsed = JSON.parse(text);
            if (parsed.actionType !== undefined && parsed.actionIndex !== undefined) {
                sendActionToGBA(parsed);
            } else if (parsed.type === 'poll') {
                if (mgbaSocket && !mgbaSocket.destroyed) {
                    mgbaSocket.write('{"type":"poll","cmd":"state"}\n');
                }
            }
        } catch (_) {
            // Ignore non-JSON browser payloads
        }
    }

    socket.on('close', () => {
        if (isWebSocket) {
            webSockets.delete(socket);
            console.log('[P2 Server] Web Browser WS disconnected.');
        } else if (socket === mgbaSocket) {
            mgbaSocket = null;
            console.log('[P2 Server] mGBA Lua Bridge disconnected.');
            broadcastMgbaStatus(false);
        }
    });

    socket.on('error', () => {
        // Ignore transient reset errors
    });
});

bridgeServer.listen(WS_PORT, HOST, () => {
    console.log(`[P2 Server] WebSocket & TCP Bridge listening on port ${WS_PORT}`);
});
