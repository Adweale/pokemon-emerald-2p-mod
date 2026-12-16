-- =============================================================================
-- mgba_bridge.lua — Revamped mGBA Lua Bridge for Pokemon Emerald 2P Mod
-- =============================================================================
-- Reads the 624-byte gP2StateBuffer from EWRAM, streams JSON battle state to
-- the TCP relay server (:8080), and writes sequenced P2 actions back into
-- gP2ActionBuffer before clearing gP2WaitingForInput.
--
-- Revamp fixes:
--   1. Explicit pollRequested flag so browser reconnects while waiting==0
--      always receive a fresh non-replayed state on the very next frame.
--   2. Exports real lastMoveAttacker (o+620) & lastMoveTarget (o+621) from RAM
--      for accurate double-battle target logging.
--   3. Rolling actionSeq wraps 1..255 (never 0) and clears lineBuffer on drop.
--   4. Updated default gP2ActionBuffer = 0x0203D1DC for the 624-byte struct.
-- =============================================================================

local SERVER_HOST = "127.0.0.1"
local SERVER_PORT = 8080

-- Default EWRAM symbols (revamped 624-byte P2BattleState build).
-- Always overridden by symbols.json when present (run export_symbols.py).
local SYMBOLS = {
    gP2WaitingForInput = 0x0203CF68,
    gP2ModeEnabled     = 0x0203CF69,
    gP2StateBuffer     = 0x0203CF6C,
    gP2ActionBuffer    = 0x0203D1DC,
}

local mem = emu.memory.wram

local function loadSymbols()
    local candidates = {
        "tools/p2_bridge/symbols.json",
        "symbols.json",
        "../tools/p2_bridge/symbols.json",
    }
    -- Also try resolving relative to this script's own directory if debug info exists
    local okSrc, srcInfo = pcall(debug.getinfo, 1, "S")
    if okSrc and srcInfo and srcInfo.source and srcInfo.source:sub(1, 1) == "@" then
        local dir = srcInfo.source:sub(2):match("^(.*[/\\])")
        if dir then
            table.insert(candidates, 1, dir .. "symbols.json")
        end
    end

    for _, cand in ipairs(candidates) do
        local f = io.open(cand, "r")
        if f then
            local content = f:read("*a")
            f:close()
            if content then
                for k, v in content:gmatch('"([^"]+)"%s*:%s*"(0x[0-9a-fA-F]+)"') do
                    local num = tonumber(v)
                    if num and SYMBOLS[k] ~= nil then
                        SYMBOLS[k] = num
                        console:log("P2 Bridge Symbol " .. k .. " -> 0x" .. string.format("%08X", SYMBOLS[k]))
                    end
                end
                console:log("P2 Bridge: loaded " .. cand)
                return
            end
        end
    end
    console:log("P2 Bridge: no symbols.json found - using default 624-byte addresses (modded ROM required)")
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

-- EWRAM is (NOLOAD) and boots zeroed; activate P2 control on script attach.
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
local lastMsgSeq = -1
local pollRequested = false
local connectAttempts = 0

-- Rolling freshness counter (1..255, never 0) written to gP2ActionBuffer.actionSeq (o+6).
local actionSeqCounter = 0

-- Auto-detect mGBA socket.connect binding shape:
--   mGBA >= 0.10.2: socket.connect(host, port)      (2 params)
--   mGBA 0.10.0/1:  socket:connect(host, port)      (3 params)
local socketConnectParams = 0
local okInfo, info = pcall(debug.getinfo, socket.connect, "u")
if okInfo and info and info.nparams then
    socketConnectParams = info.nparams
    console:log("P2 Bridge Lua: socket.connect signature detected with " .. socketConnectParams .. " parameters")
end
if socketConnectParams < 2 then socketConnectParams = 2 end

local function closeSocket()
    lineBuffer = ""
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
        local ok = pcall(function()
            created = socket.connect(SERVER_HOST, SERVER_PORT)
        end)
        if not ok then created = nil end
    else
        local ok = pcall(function()
            created = socket.connect(socket, SERVER_HOST, SERVER_PORT)
        end)
        if not ok then created = nil end
    end

    if created then
        sock = created
        connected = true
        connectAttempts = 0
        lastSentTurnState = nil
        pollRequested = true -- push fresh snapshot immediately upon reconnect
        console:log("P2 Bridge Lua: Connected to server at " .. SERVER_HOST .. ":" .. SERVER_PORT)
        local okSent = pcall(sock.send, sock, '{"type":"identify","client":"mgba"}\n')
        if not okSent then
            console:warn("P2 Bridge Lua: identify send failed")
        end
    else
        connectAttempts = connectAttempts + 1
        if connectAttempts == 1 or connectAttempts % 30 == 0 then
            console:log("P2 Bridge Lua: server not reachable yet (attempt " .. connectAttempts
                .. "), make sure tools/p2_bridge/server/server.js or server.py is running")
        end
    end
end

-- Memory helpers
local function read8(offset) return mem:read8(offset) end
local function read16(offset) return mem:read16(offset) end
local function write8(offset, val) mem:write8(offset, val & 0xFF) end
local function write16(offset, val) mem:write16(offset, val & 0xFFFF) end

-- Read NUL-terminated status string ("SLP"/"PSN"/"BRN"/"FRZ"/"PAR"/"NONE").
local function readStatusStr(offset, maxBytes)
    local limit = (maxBytes or 5) - 1
    local chars = {}
    for i = 0, limit do
        local b = read8(offset + i)
        if b == 0 then break end
        if b >= 32 and b <= 126 then
            chars[#chars + 1] = string.char(b)
        end
    end
    local s = table.concat(chars)
    if #s == 0 then return "NONE" end
    return s
end

-- Convert raw Gen 3 STATUS1_* bitmask (u16) to explicit wire status string.
local function statusToStr(raw)
    if not raw or raw == 0 then return "NONE" end
    if (raw & 0x07) ~= 0 then return "SLP" end
    if (raw & 0x08) ~= 0 or (raw & 0x80) ~= 0 then return "PSN" end
    if (raw & 0x10) ~= 0 then return "BRN" end
    if (raw & 0x20) ~= 0 then return "FRZ" end
    if (raw & 0x40) ~= 0 then return "PAR" end
    return "NONE"
end

-- Read 624-byte P2BattleState struct from GBA EWRAM (keep in sync with include/p2_bridge.h)
local function readBattleState()
    local state = {}
    local o = ADDR_STATE

    state.p2MonIndex       = read8(o + 0)
    state.p2StatusCond     = readStatusStr(o + 1, 5)
    state.p2MonSpecies     = read16(o + 6)
    state.p2MonCurrentHP   = read16(o + 8)
    state.p2MonMaxHP       = read16(o + 10)

    state.p2Moves = {}
    for i = 0, 3 do
        state.p2Moves[i + 1] = read16(o + 12 + (i * 2))
    end

    state.p2PP = {}
    for i = 0, 3 do
        state.p2PP[i + 1] = read8(o + 20 + i)
    end

    state.p2PartyMaxHP = {}
    for i = 0, 5 do
        state.p2PartyMaxHP[i + 1] = read8(o + 24 + i)
    end

    state.p2PartyHP = {}
    for i = 0, 5 do
        state.p2PartyHP[i + 1] = read16(o + 30 + (i * 2))
    end

    state.p1StatusCond     = readStatusStr(o + 43, 5)
    state.p1MonCurrentHP   = read16(o + 48)
    state.p1MonMaxHP       = read16(o + 50)

    state.p2PartySpecies = {}
    for i = 0, 5 do
        state.p2PartySpecies[i + 1] = read16(o + 52 + (i * 2))
    end

    state.p1MonSpecies     = read16(o + 64)
    state.p1PartyAlive     = read8(o + 66)
    state.turnCount        = read8(o + 67)
    state.p1Level          = read8(o + 68)
    state.p2Level          = read8(o + 69)
    state.p1Gender         = read8(o + 70)
    state.p2Gender         = read8(o + 71)

    -- lastMessage: 128 raw bytes at o+72
    local msgChars = {}
    for i = 0, 127 do
        local c = read8(o + 72 + i)
        if c == 0 then break end
        if c == 10 or c == 13 then c = 32 end
        if c >= 32 and c <= 126 then
            msgChars[#msgChars + 1] = string.char(c)
        end
    end
    state.lastMessage = table.concat(msgChars)

    -- msgSequenceId at o+200
    state.msgSequenceId = read16(o + 200)

    -- availableItems: 4 x u16 at o+202
    state.availableItems = {}
    for i = 0, 3 do
        state.availableItems[i + 1] = read16(o + 202 + (i * 2))
    end

    -- battleEnded latch at o+210 (o+211 is internal itemTargetSlot)
    state.battleEnded = read8(o + 210) & 1

    -- Doubles & forced-switch fields (o+212..o+258)
    state.isDoubleBattle  = read8(o + 212) & 1
    state.forceSwitch     = read8(o + 213) & 1
    state.p2MonIndex2     = read8(o + 214)
    state.p2StatusCond2   = readStatusStr(o + 215, 7)
    state.p2MonSpecies2   = read16(o + 222)
    state.p2MonCurrentHP2 = read16(o + 224)
    state.p2MonMaxHP2     = read16(o + 226)

    state.p2Moves2 = {}
    for i = 0, 3 do
        state.p2Moves2[i + 1] = read16(o + 228 + (i * 2))
    end

    state.p2PP2 = {}
    for i = 0, 3 do
        state.p2PP2[i + 1] = read8(o + 236 + i)
    end

    state.p2Level2        = read8(o + 240)
    state.p2Gender2       = read8(o + 241)
    state.p1MonSpecies2   = read16(o + 242)
    state.p1MonCurrentHP2 = read16(o + 244)
    state.p1MonMaxHP2     = read16(o + 246)
    state.p1StatusCond2   = readStatusStr(o + 248, 7)
    state.p1Level2        = read8(o + 255)
    state.p1Gender2       = read8(o + 256)
    state.p1BattlerId     = read8(o + 257)
    state.p1BattlerId2    = read8(o + 258)

    -- partyData: 6 x struct P2PartyMember at o+260 (stride 60 bytes)
    state.partyData = {}
    local pdBase = o + 260
    for i = 0, 5 do
        local bo = pdBase + (i * 60)
        local m = {}
        m.species  = read16(bo + 0)
        m.level    = read8(bo + 2)
        m.gender   = read8(bo + 3)
        m.curHP    = read16(bo + 4)
        m.maxHP    = read16(bo + 6)
        m.status   = read16(bo + 8)
        m.stats    = {}
        for s = 0, 5 do m.stats[s + 1] = read16(bo + 10 + (s * 2)) end
        m.moves    = {}
        for s = 0, 3 do m.moves[s + 1] = read16(bo + 22 + (s * 2)) end
        m.pp       = {}
        for s = 0, 3 do m.pp[s + 1] = read8(bo + 30 + s) end
        m.ppMax    = {}
        for s = 0, 3 do m.ppMax[s + 1] = read8(bo + 34 + s) end
        m.types    = {}
        for s = 0, 3 do m.types[s + 1] = read8(bo + 38 + s) end
        m.powers   = {}
        for s = 0, 3 do m.powers[s + 1] = read16(bo + 42 + (s * 2)) end
        m.accuracy = {}
        for s = 0, 3 do m.accuracy[s + 1] = read16(bo + 50 + (s * 2)) end
        state.partyData[i + 1] = m
    end

    -- Real move attacker/target battler IDs captured by C bridge (o+620, o+621)
    state.lastMoveAttacker = read8(o + 620)
    state.lastMoveTarget   = read8(o + 621)

    return state
end

local function serializeJSON(state)
    local movesArr     = "[" .. table.concat(state.p2Moves, ",") .. "]"
    local ppArr        = "[" .. table.concat(state.p2PP, ",") .. "]"
    local partySpecArr = "[" .. table.concat(state.p2PartySpecies, ",") .. "]"
    local partyMaxArr  = "[" .. table.concat(state.p2PartyMaxHP, ",") .. "]"
    local partyHpArr   = "[" .. table.concat(state.p2PartyHP, ",") .. "]"
    local itemsArr     = "[" .. table.concat(state.availableItems, ",") .. "]"
    local moves2Arr    = "[" .. table.concat(state.p2Moves2, ",") .. "]"
    local pp2Arr       = "[" .. table.concat(state.p2PP2, ",") .. "]"
    local msg          = state.lastMessage:gsub('["\\]', " ")

    local pdParts = {}
    for i = 1, 6 do
        local m = state.partyData[i]
        local stats    = "[" .. table.concat(m.stats, ",") .. "]"
        local moves    = "[" .. table.concat(m.moves, ",") .. "]"
        local pp       = "[" .. table.concat(m.pp, ",") .. "]"
        local ppMax    = "[" .. table.concat(m.ppMax, ",") .. "]"
        local types    = "[" .. table.concat(m.types, ",") .. "]"
        local powers   = "[" .. table.concat(m.powers, ",") .. "]"
        local accuracy = "[" .. table.concat(m.accuracy, ",") .. "]"
        pdParts[i] = string.format(
            '{"species":%d,"level":%d,"gender":%d,"curHP":%d,"maxHP":%d,"status":"%s","stats":%s,"moves":%s,"pp":%s,"ppMax":%s,"types":%s,"powers":%s,"accuracy":%s}',
            m.species, m.level, m.gender, m.curHP, m.maxHP, statusToStr(m.status),
            stats, moves, pp, ppMax, types, powers, accuracy
        )
    end
    local partyDataArr = "[" .. table.concat(pdParts, ",") .. "]"

    return string.format(
        '{"type":"state","waiting":%d,"msgSequenceId":%d,"battleEnded":%d,"isDoubleBattle":%d,"forceSwitch":%d,"p2MonIndex":%d,"p2MonIndex2":%d,"p2StatusCond":"%s","p2StatusCond2":"%s","p2MonSpecies":%d,"p2MonSpecies2":%d,"p2MonCurrentHP":%d,"p2MonMaxHP":%d,"p2MonCurrentHP2":%d,"p2MonMaxHP2":%d,"p2Moves":%s,"p2Moves2":%s,"p2PP":%s,"p2PP2":%s,"p2PartySpecies":%s,"p2PartyMaxHP":%s,"p2PartyHP":%s,"p1MonSpecies":%d,"p1MonSpecies2":%d,"p1StatusCond":"%s","p1StatusCond2":"%s","p1MonCurrentHP":%d,"p1MonMaxHP":%d,"p1MonCurrentHP2":%d,"p1MonMaxHP2":%d,"p1PartyAlive":%d,"turnCount":%d,"p1Level":%d,"p2Level":%d,"p2Level2":%d,"p1Gender":%d,"p2Gender":%d,"p2Gender2":%d,"p1Level2":%d,"p1Gender2":%d,"p1BattlerId":%d,"p1BattlerId2":%d,"lastMoveAttacker":%d,"lastMoveTarget":%d,"availableItems":%s,"partyData":%s,"lastMessage":"%s"}',
        state.waiting,
        state.msgSequenceId,
        state.battleEnded,
        state.isDoubleBattle,
        state.forceSwitch,
        state.p2MonIndex,
        state.p2MonIndex2,
        state.p2StatusCond,
        state.p2StatusCond2,
        state.p2MonSpecies,
        state.p2MonSpecies2,
        state.p2MonCurrentHP,
        state.p2MonMaxHP,
        state.p2MonCurrentHP2,
        state.p2MonMaxHP2,
        movesArr,
        moves2Arr,
        ppArr,
        pp2Arr,
        partySpecArr,
        partyMaxArr,
        partyHpArr,
        state.p1MonSpecies,
        state.p1MonSpecies2,
        state.p1StatusCond,
        state.p1StatusCond2,
        state.p1MonCurrentHP,
        state.p1MonMaxHP,
        state.p1MonCurrentHP2,
        state.p1MonMaxHP2,
        state.p1PartyAlive,
        state.turnCount,
        state.p1Level,
        state.p2Level,
        state.p2Level2,
        state.p1Gender,
        state.p2Gender,
        state.p2Gender2,
        state.p1Level2,
        state.p1Gender2,
        state.p1BattlerId,
        state.p1BattlerId2,
        state.lastMoveAttacker,
        state.lastMoveTarget,
        itemsArr,
        partyDataArr,
        msg
    )
end

local function reportToServer(jsonLine)
    if sock and connected then
        pcall(sock.send, sock, jsonLine .. "\n")
    end
end

local function parseIncomingLine(line)
    console:log("P2 Bridge Lua Received: " .. line)

    -- Forced poll on browser reconnect: set pollRequested=true so frameLoop
    -- broadcasts immediately on the next frame EVEN WHEN waiting==0.
    if line:find('"type"%s*:%s*"poll"') then
        lastSentTurnState = nil
        pollRequested = true
        console:log("P2 Bridge Lua: poll received - queued immediate state broadcast")
        return
    end

    local actType = line:match('"actionType"%s*:%s*(%d+)')
    local actIdx  = line:match('"actionIndex"%s*:%s*(%d+)')
    local actTgt  = line:match('"targetPartyIndex"%s*:%s*(%d+)')
    local actItem = line:match('"itemId"%s*:%s*(%d+)')
    local actTgt2 = line:match('"moveTarget"%s*:%s*(%d+)')

    if actType and actIdx then
        local aType = tonumber(actType)
        local aIdx  = tonumber(actIdx)
        local aTgt  = (actTgt and tonumber(actTgt)) or 0xFF
        local aItem = (actItem and tonumber(actItem)) or 0
        local aTgt2 = (actTgt2 and tonumber(actTgt2)) or 0xFF

        local okApply, errApply = pcall(function()
            -- Rolling 1..255 counter (never 0, matching C boot-zeroed sP2ConsumedActionSeq)
            local actSeq = (tonumber(actionSeqCounter) or 0) + 1
            if actSeq > 255 then actSeq = 1 end
            actionSeqCounter = actSeq

            write8(ADDR_ACTION + 0, aType)
            write8(ADDR_ACTION + 1, aIdx)
            write8(ADDR_ACTION + 2, aTgt)
            write8(ADDR_ACTION + 3, aTgt2)
            write16(ADDR_ACTION + 4, aItem)
            write8(ADDR_ACTION + 6, actSeq)

            -- Clear gP2WaitingForInput to resume GBA controller
            write8(ADDR_WAITING, 0)
            console:log(string.format(
                "P2 Action Applied: type=%d idx=%d partyTgt=%d moveTgt=%d item=%d seq=%d",
                aType, aIdx, aTgt, aTgt2, aItem, actSeq
            ))
            reportToServer(string.format('{"type":"actionApplied","seq":%d,"waiting":0}', actSeq))
        end)

        if not okApply then
            console:error("P2 Bridge Lua ACTION ERROR: " .. tostring(errApply))
            reportToServer('{"type":"luaError","error":"' .. tostring(errApply):gsub('["\\]', ' ') .. '"}')
        end
        lastSentTurnState = nil
    end
end

local frameCounter = 0
local framesNoSignal = 0
local warnedNoSignal = false

console:log(string.format(
    "P2 Bridge: watching gP2WaitingForInput @ 0x%08X, gP2StateBuffer @ 0x%08X, gP2ActionBuffer @ 0x%08X",
    SYMBOLS.gP2WaitingForInput, SYMBOLS.gP2StateBuffer, SYMBOLS.gP2ActionBuffer
))

local function frameLoop()
    frameCounter = frameCounter + 1

    if not connected then
        if frameCounter % 60 == 0 then
            connectToServer()
        end
        return
    end

    -- Read incoming socket commands from relay server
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
        local okRecv, chunk, err = pcall(sock.receive, sock, 4096)
        if not okRecv or not chunk then
            connected = false
            console:log("P2 Bridge Lua: Socket disconnected: " .. tostring(err))
            closeSocket()
            return
        end
        lineBuffer = lineBuffer .. chunk
        if #lineBuffer > 65536 then
            lineBuffer = ""
        end
        while true do
            local nl = lineBuffer:find("\n", 1, true)
            if not nl then break end
            local line = lineBuffer:sub(1, nl - 1):gsub("\r$", "")
            lineBuffer = lineBuffer:sub(nl + 1)
            if #line > 0 then
                parseIncomingLine(line)
            end
        end
    end

    -- Broadcast on decision points, new battle messages, OR explicit reconnect poll.
    local isWaiting = read8(ADDR_WAITING) & 1
    local curSeq = read16(ADDR_STATE + 200)
    local seqChanged = curSeq ~= lastMsgSeq

    if isWaiting == 1 or seqChanged or pollRequested then
        if isWaiting == 1 then
            framesNoSignal = 0
        end
        local forced = pollRequested
        pollRequested = false
        lastMsgSeq = curSeq

        local state = readBattleState()
        state.waiting = isWaiting
        local jsonPayload = serializeJSON(state)

        if forced or jsonPayload ~= lastSentTurnState then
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
        framesNoSignal = framesNoSignal + 1
        if not warnedNoSignal and framesNoSignal > 60 * 15 then
            warnedNoSignal = true
            console:warn(string.format(
                "P2 Bridge: no gP2WaitingForInput signal seen for 15s at 0x%08X. Ensure the ROM was built with the revamped patch and symbols.json matches your build.",
                SYMBOLS.gP2WaitingForInput
            ))
        end
    end
end

if callbacks and callbacks.add then
    callbacks:add("frame", frameLoop)
elseif emu and emu.addFrameCallback then
    emu:addFrameCallback(frameLoop)
end

console:log("P2 Bridge Lua script (Revamped) loaded successfully.")
