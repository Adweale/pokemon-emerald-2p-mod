-- =====================================================================
-- tools/p2_bridge/mgba_bridge.lua
-- mGBA Lua Script Bridge for Pokeemerald Browser-Controlled Player 2 Mod
-- =====================================================================

local SERVER_HOST = "127.0.0.1"
local SERVER_PORT = 8080

-- Memory Domain
local mem = emu.memory.wram
if not mem then
    mem = emu.memory.ewram
end
if not mem then
    console:error("P2 Bridge: Could not find EWRAM/WRAM memory domain in mGBA")
    return
end

-- Default symbol addresses for THIS build (pokeemerald.gba, 2026-08-13).
-- They are the exact addresses exported from pokeemerald.map by export_symbols.py;
-- symbols.json in the script directory overrides them if present.
local SYMBOLS = {
    gP2WaitingForInput = 0x0203CF64,
    gP2StateBuffer     = 0x0203CF68,
    gP2ActionBuffer    = 0x0203CFA4,
    gP2ModeEnabled     = 0x0203CF65
}

-- Load symbols from symbols.json if present.
-- mGBA provides `script.dir` (directory of the loaded script), so we look
-- there FIRST: io.open() is relative to mGBA's working directory, which is
-- usually the ROM folder and NOT the script folder.
local function loadSymbols()
    local ld = (script and script.dir) or ""
    if ld ~= "" and not ld:match("[/\\]$") then
        ld = ld .. "/"
    end
    local candidates = {
        (ld ~= "") and (ld .. "symbols.json") or nil,
        "symbols.json",
        "tools/p2_bridge/symbols.json"
    }
    for _, cand in ipairs(candidates) do
        if type(cand) == "string" then
            local f = io.open(cand, "r")
            if f then
                local content = f:read("*a")
                f:close()
                for k, v in content:gmatch('"([^"]+)":%s*"0x([0-9a-fA-F]+)"') do
                    if SYMBOLS[k] then
                        SYMBOLS[k] = tonumber(v, 16)
                        console:log("P2 Bridge Symbol " .. k .. " -> 0x" .. string.format("%08X", SYMBOLS[k]))
                    end
                end
                console:log("P2 Bridge: loaded " .. cand)
                return
            end
        end
    end
    console:log("P2 Bridge: no symbols.json found - using default fixed addresses (modded ROM required)")
end

loadSymbols()

local function toOffset(addr)
    if addr >= 0x02000000 then
        return addr - 0x02000000
    end
    return addr
end

local ADDR_WAITING = toOffset(SYMBOLS.gP2WaitingForInput)
local ADDR_STATE   = toOffset(SYMBOLS.gP2StateBuffer)
local ADDR_ACTION  = toOffset(SYMBOLS.gP2ActionBuffer)
local ADDR_ENABLED = toOffset(SYMBOLS.gP2ModeEnabled)

-- Attach-time self test: gP2ModeEnabled must be 1 in a modded ROM.
-- IMPORTANT: pokeemerald's EWRAM section is (NOLOAD) - it boots zeroed and
-- C initializers like "= 1" are NEVER applied. So we must enable the mod here.
local enabledVal = mem:read8(ADDR_ENABLED)
console:log(string.format("P2 Bridge: gP2ModeEnabled @ 0x%08X = %d", SYMBOLS.gP2ModeEnabled, enabledVal))
if enabledVal ~= 1 then
    mem:write8(ADDR_ENABLED, 1)
    console:log("P2 Bridge: EWRAM NOLOAD - wrote gP2ModeEnabled=1, P2 control activated")
end

local sock = nil
local connected = false
local lineBuffer = ""
local lastSentTurnState = nil
local connectAttempts = 0

-- Detect the shape of the mGBA socket.connect binding for this build:
--   mGBA >= 0.10.2 / master: socket.connect(address, port)            (2 params)
--   mGBA 0.10.0/0.10.1:      socket:connect(address, port) (self,..)  (3 params)
-- Calling it with the wrong shape shifts the arguments and crashes C++
-- argument translation with "translating arguments into runtime".
local socketConnectParams = 0
local okInfo, info = pcall(debug.getinfo, socket.connect, "u")
if okInfo and info and info.nparams then
    socketConnectParams = info.nparams
    console:log("P2 Bridge Lua: socket.connect signature detected with " .. socketConnectParams .. " parameters")
end
if socketConnectParams < 2 then socketConnectParams = 2 end

local function closeSocket()
    if sock then
        local okClose = pcall(sock.close, sock)
        if not okClose then pcall(sock.close) end
        sock = nil
    end
end

local function connectToServer()
    if connected then return end
    closeSocket()

    local created
    if socketConnectParams == 2 then
        -- mGBA >= 0.10.2: socket.connect is a plain function (dot call)
        local ok = pcall(function()
            created = socket.connect(SERVER_HOST, SERVER_PORT)
        end)
        if not ok then created = nil end
    else
        -- mGBA 0.10.x: socket:connect is a method (colon call)
        local ok = pcall(function()
            created = socket.connect(socket, SERVER_HOST, SERVER_PORT)
        end)
        if not ok then created = nil end
    end

    if created then
        sock = created
        connected = true
        connectAttempts = 0
        lastSentTurnState = nil -- force a re-broadcast after reconnect (frozen turns included)
        console:log("P2 Bridge Lua: Connected to server at " .. SERVER_HOST .. ":" .. SERVER_PORT)
        local okSent = pcall(sock.send, sock, '{"type":"identify","client":"mgba"}\n')
        if not okSent then
            console:warn("P2 Bridge Lua: identify send failed")
        end
    else
        connectAttempts = connectAttempts + 1
        if connectAttempts == 1 or connectAttempts % 30 == 0 then
            console:log("P2 Bridge Lua: server not reachable yet (attempt " .. connectAttempts
                .. "), make sure tools/p2_bridge/server/server.js is running")
        end
    end
end

-- Memory helper functions
local function read8(offset) return mem:read8(offset) end
local function read16(offset) return mem:read16(offset) end
local function write8(offset, val) mem:write8(offset, val & 0xFF) end

-- Read P2BattleState struct from GBA RAM
local function readBattleState()
    local state = {}
    local o = ADDR_STATE

    state.p2MonIndex       = read8(o + 0)
    state.p2StatusCond     = read8(o + 1)
    state.p2MonSpecies     = read16(o + 2)
    state.p2MonCurrentHP   = read16(o + 4)
    state.p2MonMaxHP       = read16(o + 6)

    state.p2Moves = {}
    for i = 0, 3 do
        state.p2Moves[i + 1] = read16(o + 8 + (i * 2))
    end

    state.p2PP = {}
    for i = 0, 3 do
        state.p2PP[i + 1] = read8(o + 16 + i)
    end

    state.p2PartySpecies = {}
    for i = 0, 5 do
        state.p2PartySpecies[i + 1] = read16(o + 44 + (i * 2))
    end

    state.p2PartyMaxHP = {}
    for i = 0, 5 do
        state.p2PartyMaxHP[i + 1] = read8(o + 20 + i)
    end

    state.p2PartyHP = {}
    for i = 0, 5 do
        state.p2PartyHP[i + 1] = read16(o + 26 + (i * 2))
    end

    local p1Sp16 = read16(o + 56)
    state.p1MonSpecies     = p1Sp16
    state.p1MonCurrentHP   = read16(o + 40)
    state.p1MonMaxHP       = read16(o + 42)
    state.p1StatusCond     = read8(o + 39)
    state.p1PartyAlive     = read8(o + 58)

    return state
end

-- Helper to serialize table into simple JSON
local function serializeJSON(state)
    local movesArr = "[" .. table.concat(state.p2Moves, ",") .. "]"
    local ppArr = "[" .. table.concat(state.p2PP, ",") .. "]"
    local partySpecArr = "[" .. table.concat(state.p2PartySpecies, ",") .. "]"
    local partyMaxArr = "[" .. table.concat(state.p2PartyMaxHP, ",") .. "]"
    local partyHpArr = "[" .. table.concat(state.p2PartyHP, ",") .. "]"

    return string.format(
        '{"type":"state","waiting":true,"p2MonIndex":%d,"p2StatusCond":%d,"p2MonSpecies":%d,"p2MonCurrentHP":%d,"p2MonMaxHP":%d,"p2Moves":%s,"p2PP":%s,"p2PartySpecies":%s,"p2PartyMaxHP":%s,"p2PartyHP":%s,"p1MonSpecies":%d,"p1StatusCond":%d,"p1MonCurrentHP":%d,"p1MonMaxHP":%d,"p1PartyAlive":%d}',
        state.p2MonIndex,
        state.p2StatusCond,
        state.p2MonSpecies,
        state.p2MonCurrentHP,
        state.p2MonMaxHP,
        movesArr,
        ppArr,
        partySpecArr,
        partyMaxArr,
        partyHpArr,
        state.p1MonSpecies,
        state.p1StatusCond,
        state.p1MonCurrentHP,
        state.p1MonMaxHP,
        state.p1PartyAlive
    )
end

-- Handle incoming commands from server/browser
local function parseIncomingLine(line)
    console:log("P2 Bridge Lua Received: " .. line)
    
    -- Extract actionType and actionIndex
    local actType = line:match('"actionType"%s*:%s*(%d+)')
    local actIdx  = line:match('"actionIndex"%s*:%s*(%d+)')

    if actType and actIdx then
        local aType = tonumber(actType)
        local aIdx  = tonumber(actIdx)

        -- Write action into gP2ActionBuffer
        write8(ADDR_ACTION + 0, aType)
        write8(ADDR_ACTION + 1, aIdx)

        -- Clear gP2WaitingForInput to resume GBA logic
        write8(ADDR_WAITING, 0)
        console:log(string.format("P2 Action Applied to GBA RAM: type=%d, index=%d. Set waiting=0.", aType, aIdx))
        lastSentTurnState = nil
    end
end

local frameCounter = 0
local framesNoSignal = 0
local warnedNoSignal = false

console:log(string.format("P2 Bridge: watching gP2WaitingForInput @ 0x%08X, gP2StateBuffer @ 0x%08X, gP2ActionBuffer @ 0x%08X",
    SYMBOLS.gP2WaitingForInput, SYMBOLS.gP2StateBuffer, SYMBOLS.gP2ActionBuffer))

local function frameLoop()
    frameCounter = frameCounter + 1

    -- Attempt server connection every 60 frames if disconnected
    if not connected then
        if frameCounter % 60 == 0 then
            connectToServer()
        end
        return
    end

    -- Process socket input from server
    local hasData = false
    if sock then
        local okHas, resHas = pcall(sock.hasdata, sock)
        if not okHas then
            connected = false
            console:log("P2 Bridge Lua: Socket error, reconnecting...")
            closeSocket()
            return
        end
        hasData = resHas
    end
    if hasData then
        local okRecv, chunk, err = pcall(sock.receive, sock, 1024)
        if not okRecv or not chunk then
            connected = false
            console:log("P2 Bridge Lua: Socket disconnected: " .. tostring(err))
            closeSocket()
            return
        end
        lineBuffer = lineBuffer .. chunk
        while true do
            local nl = lineBuffer:find("\n")
            if not nl then break end
            local line = lineBuffer:sub(1, nl - 1)
            lineBuffer = lineBuffer:sub(nl + 1)
            if #line > 0 then
                parseIncomingLine(line)
            end
        end
    end

    -- Check if GBA is waiting for P2 input
    local isWaiting = read8(ADDR_WAITING)
    if isWaiting == 1 then
        framesNoSignal = 0
        local dump = {}
        for i = 0, 58 do
            dump[i + 1] = string.format("%02X", read8(ADDR_STATE + i))
        end
        console:log("P2 Bridge DEBUG state bytes: " .. table.concat(dump, " "))
        local state = readBattleState()
        local jsonPayload = serializeJSON(state)

        -- Send state payload when state changes or initial turn wait
        if jsonPayload ~= lastSentTurnState then
            lastSentTurnState = jsonPayload
            local okSend = pcall(sock.send, sock, jsonPayload .. "\n")
            if not okSend then
                connected = false
                console:log("P2 Bridge Lua: Socket send failed, reconnecting...")
                closeSocket()
                return
            end
            console:log("P2 Bridge Lua: Broadcasted Battle State to Server.")
        end
    else
        -- Watchdog: if we never see a P2 turn request, the ROM likely is not
        -- built with the mod patch (or the addresses do not match the build).
        framesNoSignal = framesNoSignal + 1
        if not warnedNoSignal and framesNoSignal > 60 * 15 then
            warnedNoSignal = true
            console:warn("P2 Bridge: no gP2WaitingForInput signal seen for 15s at 0x"
                .. string.format("%08X", SYMBOLS.gP2WaitingForInput)
                .. ". The ROM must be built with the mod patch (PATCH_p2_bridge.txt + src/p2_bridge.c), "
                .. "and symbols.json must match your build if the addresses moved.")
        end
    end
end

-- Attach callback
if callbacks and callbacks.add then
    callbacks:add("frame", frameLoop)
elseif emu and emu.addFrameCallback then
    emu:addFrameCallback(frameLoop)
end

console:log("P2 Bridge Lua script loaded successfully.")
