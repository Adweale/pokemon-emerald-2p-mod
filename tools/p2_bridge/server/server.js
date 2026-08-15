const http = require('http');
const fs = require('fs');
const path = require('path');
const net = require('net');
const crypto = require('crypto');

/*
 * Pokeemerald P2 Bridge Server
 * Serves Browser Client on http://localhost:3000
 * Hosts WebSocket & TCP Bridge Server on port 8080
 */

const HTTP_PORT = 3000;
const WS_PORT = 8080;
const PUBLIC_DIR = path.join(__dirname, 'public');

// Active client sockets
let mgbaSocket = null;
const webSockets = new Set();
let latestBattleState = null;

// Helper to format HTTP response
function serveFile(req, res) {
    const pathName = decodeURIComponent(req.url.split('?')[0]);
    let filePath = path.join(PUBLIC_DIR, pathName === '/' ? 'index.html' : pathName);
    const ext = path.extname(filePath).toLowerCase();

    const mimeTypes = {
        '.html': 'text/html',
        '.js': 'text/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.svg': 'image/svg+xml'
    };

    const contentType = mimeTypes[ext] || 'application/octet-stream';

    fs.readFile(filePath, (err, content) => {
        if (err) {
            if (err.code === 'ENOENT') {
                res.writeHead(404, { 'Content-Type': 'text/plain' });
                res.end('404 Not Found');
            } else {
                res.writeHead(500);
                res.end(`Server Error: ${err.code}`);
            }
        } else {
            res.writeHead(200, { 'Content-Type': contentType });
            res.end(content, 'utf-8');
        }
    });
}

// 1. Create HTTP Static Server on Port 3000
const httpServer = http.createServer(serveFile);
httpServer.listen(HTTP_PORT, () => {
    console.log(`[P2 Server] Web UI available at http://localhost:${HTTP_PORT}`);
});

// WebSocket Frame Encoder (server -> client, unmasked)
function encodeWSFrame(payload, opcode = 0x1) {
    const data = Buffer.from(payload, 'utf-8');
    const length = data.length;
    let header;

    if (length <= 125) {
        header = Buffer.alloc(2);
        header[0] = 0x80 | opcode; // FIN + opcode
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

// RFC6455 frame parser (client -> server, masked).
// Returns a list of complete frames; leaves partial frames in the buffer.
function parseWSFrames(buffer) {
    const frames = [];
    let offset = 0;

    while (buffer.length - offset >= 2) {
        const b0 = buffer[offset];
        const b1 = buffer[offset + 1];
        const fin = (b0 & 0x80) !== 0;
        const opcode = b0 & 0x0F;
        const masked = (b1 & 0x80) !== 0;
        let len = b1 & 0x7F;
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

        // Control frames must not have a payload longer than 125 bytes
        if (opcode >= 0x8 && len > 125) {
            offset += headerLen;
            continue;
        }

        let maskKey = null;
        if (masked) {
            if (buffer.length - offset < headerLen + 4) break;
            maskKey = buffer.slice(offset + headerLen, offset + headerLen + 4);
            headerLen += 4;
        }

        const total = headerLen + len;
        if (buffer.length - offset < total) break; // incomplete frame, wait for more

        let payload = Buffer.from(buffer.slice(offset + headerLen, offset + total));
        if (masked && maskKey) {
            for (let i = 0; i < payload.length; i++) {
                payload[i] ^= maskKey[i % 4];
            }
        }

        frames.push({ fin, opcode, payload });
        offset += total;
    }

    return { frames, consumed: offset };
}

// Broadcast battle state to all connected browser clients
function broadcastToWebClients(dataString) {
    const frame = encodeWSFrame(dataString);
    for (const ws of webSockets) {
        try {
            ws.write(frame);
        } catch (e) {
            webSockets.delete(ws);
        }
    }
}

function broadcastMgbaStatus(connected) {
    const statusMsg = JSON.stringify({ type: 'status', mgbaConnected: connected });
    const frame = encodeWSFrame(statusMsg);
    for (const ws of webSockets) {
        try {
            ws.write(frame);
        } catch (e) {
            webSockets.delete(ws);
        }
    }
}

// Send action response to mGBA Lua bridge
function sendActionToGBA(actionJson) {
    if (!actionJson) return;
    const line = typeof actionJson === 'string' ? actionJson : JSON.stringify(actionJson);

    if (mgbaSocket) {
        try {
            mgbaSocket.write(line + '\n');
            console.log(`[P2 Server] Sending action to GBA Lua: ${line}`);
        } catch (e) {
            console.error('[P2 Server] Error writing to mGBA socket:', e.message);
            mgbaSocket = null;
        }
    } else {
        console.warn('[P2 Server] mGBA socket not connected! Action lost.');
    }
}

// 2. Dual TCP/WebSocket Server on Port 8080
const WS_OPCODE_CONT = 0x0;
const WS_OPCODE_TEXT = 0x1;
const WS_OPCODE_BINARY = 0x2;
const WS_OPCODE_CLOSE = 0x8;
const WS_OPCODE_PING = 0x9;
const WS_OPCODE_PONG = 0xA;

const bridgeServer = net.createServer((socket) => {
    let isWebSocket = false;
    let buffer = Buffer.alloc(0);
    let fragmentAccum = null; // for fragmented text messages

    socket.on('data', (chunk) => {
        buffer = Buffer.concat([buffer, chunk]);

        // WebSocket handshake request?
        if (!isWebSocket && buffer.toString('utf-8').includes('Sec-WebSocket-Key')) {
            const reqText = buffer.toString('utf-8');
            const keyMatch = reqText.match(/Sec-WebSocket-Key:\s*(.+)\r\n/i);

            if (keyMatch) {
                const wsKey = keyMatch[1].trim();
                const acceptKey = crypto.createHash('sha1')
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

                // Authoritative-client policy: only the NEWEST browser tab
                // may send actions. Zombie tabs (leftovers from page
                // refreshes) would otherwise double-deliver every action to
                // the Lua bridge, which re-applies the second copy at the
                // next decision point and plays the wrong move/switches.
                const staleSockets = [];
                for (const ws of webSockets) {
                    if (ws !== socket) staleSockets.push(ws);
                }
                for (const ws of staleSockets) {
                    webSockets.delete(ws);
                    try { ws.end(); } catch (e) {}
                    console.log('[P2 Server] Dropped stale browser tab (authoritative client replaced).');
                }

                // Send mGBA connection status
                socket.write(encodeWSFrame(JSON.stringify({ type: 'status', mgbaConnected: mgbaSocket !== null })));

                // Send current battle state if available - marked as a REPLAY.
                // A replayed snapshot can carry a stale "waiting" flag from a
                // previous session, so the browser must NOT unlock controls or
                // log anything from it; it waits for the fresh poll below.
                if (latestBattleState) {
                    const replayed = latestBattleState.replace(
                        '"type":"state"',
                        '"type":"state","replayed":true'
                    );
                    socket.write(encodeWSFrame(replayed));
                }

                // Ask the Lua bridge for a FRESH state snapshot (it will
                // re-broadcast on the next frame) so the browser never acts
                // on a stale "waiting" flag.
                if (mgbaSocket) {
                    mgbaSocket.write('{"type":"poll","cmd":"state"}\n');
                }

                buffer = Buffer.alloc(0);
            }
            return;
        }

        // Handle WebSocket Frames (client -> server)
        if (isWebSocket) {
            const { frames, consumed } = parseWSFrames(buffer);
            buffer = buffer.slice(consumed);

            for (const frame of frames) {
                switch (frame.opcode) {
                    case WS_OPCODE_PING:
                        socket.write(encodeWSFrame(frame.payload, WS_OPCODE_PONG));
                        break;
                    case WS_OPCODE_PONG:
                        break; // keepalive, nothing to do
                    case WS_OPCODE_CLOSE:
                        socket.write(encodeWSFrame(Buffer.alloc(0), WS_OPCODE_CLOSE));
                        socket.end();
                        break;
                    case WS_OPCODE_CONT:
                        if (fragmentAccum) {
                            fragmentAccum = Buffer.concat([fragmentAccum, frame.payload]);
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
                        // Not text data - ignore
                        break;
                }
            }
            return;
        }

        // Handle Plain TCP Line-delimited Messages (mGBA Lua Bridge)
        let newlineIdx;

        while ((newlineIdx = buffer.toString('utf-8').indexOf('\n')) !== -1) {
            const str = buffer.toString('utf-8');
            const line = str.substring(0, newlineIdx).trim();
            buffer = buffer.slice(newlineIdx + 1);

            if (line.length > 0) {
                try {
                    const parsed = JSON.parse(line);
                    if (parsed.type === 'identify' && parsed.client === 'mgba') {
                        if (!mgbaSocket) {
                            mgbaSocket = socket;
                            console.log('[P2 Server] mGBA Lua Bridge identified on TCP.');
                            broadcastMgbaStatus(true);
                        }
                    } else if (parsed.type === 'state') {
                        latestBattleState = line;
                        broadcastToWebClients(line);
                        console.log('[P2 Server] Broadcasted battle state to browser.');
                    } else if (parsed.actionType !== undefined && parsed.actionIndex !== undefined) {
                        // Relay browser actions that arrive via TCP (unused path)
                        mgbaSocket && mgbaSocket.write(line + '\n');
                    } else if (parsed.type === 'actionApplied') {
                        // Positive ACK from the Lua bridge (the action was
                        // written into RAM). Relay it to the browser so its
                        // send watchdog can confirm delivery.
                        console.log('[P2 Server] From Lua: ' + line);
                        broadcastToWebClients(line);
                    } else {
                        // Other diagnostics from the Lua bridge (luaError,
                        // ...): log them so failures are visible in the
                        // server log, never relay to the browser.
                        console.log('[P2 Server] From Lua: ' + line);
                    }
                } catch (e) {
                    // Non-JSON line: ignore
                }
            }
        }
        if (buffer.length > 512) {
            // Avoid unbounded growth from a noisy peer
            buffer = Buffer.alloc(0);
        }
    });

    function handleWSText(text) {
        try {
            const parsed = JSON.parse(text);
            if (parsed.actionType !== undefined && parsed.actionIndex !== undefined) {
                sendActionToGBA(parsed);
            } else if (parsed.type === 'identify') {
                // Browser-side identify - ignore
            }
        } catch (e) {
            // Garbage / non-JSON payloads are ignored, never kill the connection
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
        // Ignore socket errors (e.g. ECONNRESET)
    });
});

bridgeServer.listen(WS_PORT, () => {
    console.log(`[P2 Server] WebSocket & TCP Bridge listening on port ${WS_PORT}`);
});