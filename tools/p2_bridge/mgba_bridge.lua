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

-- Default symbol addresses for THIS build (pokeemerald.gba, 2026-08-14 doubles build).
-- They are the exact addresses exported from pokeemerald.map by export_symbols.py;
-- symbols.json in the script directory overrides them if present.
local SYMBOLS = {
    gP2WaitingForInput = 0x0203CF68,
    gP2StateBuffer     = 0x0203CF6C,
    gP2ActionBuffer    = 0x0203D1D8,
    gP2ModeEnabled     = 0x0203CF69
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
local lastMsgSeq = -1
local connectAttempts = 0

-- Rolling freshness counter written into gP2ActionBuffer.actionSeq (o+6) so
-- the C controller can tell a fresh answer from a stale/re-delivered buffer.
-- MUST be declared before parseIncomingLine (Lua locals are lexically scoped
-- from their declaration onward - a later declaration makes the reference a
-- nil global and the ACTION handler dies on the first answer).
-- Counter starts at 1: the controller's EWRAM marker (sP2ConsumedActionSeq)
-- boots zeroed, so the first answer after load always differs and passes.
local actionSeqCounter = 0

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
local function write16(offset, val) mem:write16(offset, val & 0xFFFF) end

-- Read a NUL-terminated status string ("SLP"/"PSN"/"BRN"/"FRZ"/"PAR"/"NONE").
-- The C bridge writes explicit strings (char[5] fields) so the browser never
-- interprets raw STATUS1_* bitmasks.
local function readStatusStr(offset)
    local chars = {}
    for i = 0, 4 do
        local b = read8(offset + i)
        if b == 0 then break end
        chars[#chars + 1] = string.char(b)
    end
    return table.concat(chars)
end

-- Map a raw party-member status u16 (STATUS1_* flags) to the same explicit
-- wire strings the active-mon fields carry (Gen 3 bitmasks from
-- constants/battle.h: sleep = bits 0-2, PSN 0x8, BRN 0x10, FRZ 0x20,
-- PAR 0x40, TOX 0x80).
local function statusToStr(raw)
    if not raw or raw == 0 then return "NONE" end
    if raw & 0x07 ~= 0 then return "SLP" end
    if raw & 0x08 ~= 0 then return "PSN" end
    if raw & 0x80 ~= 0 then return "PSN" end
    if raw & 0x10 ~= 0 then return "BRN" end
    if raw & 0x20 ~= 0 then return "FRZ" end
    if raw & 0x40 ~= 0 then return "PAR" end
    return "NONE"
end

-- Read P2BattleState struct from GBA RAM
local function readBattleState()
    local state = {}
    local o = ADDR_STATE

    state.p2MonIndex       = read8(o + 0)
    state.p2StatusCond     = readStatusStr(o + 1)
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

    state.p2PartySpecies = {}
    for i = 0, 5 do
        state.p2PartySpecies[i + 1] = read16(o + 52 + (i * 2))
    end

    state.p2PartyMaxHP = {}
    for i = 0, 5 do
        state.p2PartyMaxHP[i + 1] = read8(o + 24 + i)
    end

    state.p2PartyHP = {}
    for i = 0, 5 do
        state.p2PartyHP[i + 1] = read16(o + 30 + (i * 2))
    end

    local p1Sp16 = read16(o + 64)
    state.p1MonSpecies     = p1Sp16
    state.p1MonCurrentHP   = read16(o + 48)
    state.p1MonMaxHP       = read16(o + 50)
    state.p1StatusCond     = readStatusStr(o + 43)
    state.p1PartyAlive     = read8(o + 66)

    state.turnCount        = read8(o + 67)
    state.p1Level          = read8(o + 68)
    state.p2Level          = read8(o + 69)
    state.p1Gender         = read8(o + 70)
    state.p2Gender         = read8(o + 71)

    -- lastMessage: 128 raw bytes, sanitized to printable ASCII (control chars -> space)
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

    -- msgSequenceId: u16 at o+200 (bumped by the C bridge per new message)
    state.msgSequenceId = read16(o + 200)

    -- availableItems: 4x u16 at o+202 - opponent trainer bag (ITEM ids,
    -- ITEM_NONE = 0 = empty slot), compacted like the engine's own list.
    state.availableItems = {}
    for i = 0, 3 do
        state.availableItems[i + 1] = read16(o + 202 + (i * 2))
    end

    -- battleEnded: u8 at o+210 - battle-end latch set by the C bridge on the
    -- final "Player defeated/lost" line or a P2 forfeit; the browser clears
    -- its log on the 1->0 edge (new battle) and never logs once the latch is
    -- set.
    state.battleEnded = read8(o + 210) & 1

    -- Double battle flags + second-active-mon blocks (o+212..o+258).
    -- The mon1 blocks above always describe the WAITING battler; the mon2
    -- blocks carry the partner on each side (0xFF/0/zeroed in singles).
    state.isDoubleBattle = read8(o + 212)
    state.forceSwitch    = read8(o + 213) & 1
    state.p2MonIndex2    = read8(o + 214)

    state.p2StatusCond2  = readStatusStr(o + 215)
    state.p2MonSpecies2  = read16(o + 222)
    state.p2MonCurrentHP2 = read16(o + 224)
    state.p2MonMaxHP2    = read16(o + 226)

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
    state.p1StatusCond2   = readStatusStr(o + 248)
    state.p1Level2        = read8(o + 255)
    state.p1Gender2       = read8(o + 256)
    state.p1BattlerId     = read8(o + 257)
    state.p1BattlerId2    = read8(o + 258)

    -- partyData: 6 x struct P2PartyMember at o+260 - full party inspection
    -- data (species/level/gender/HP/status/stats/moveset with PP, base power,
    -- accuracy and type per move). Slots without a Pokemon carry 0.
    -- NOTE: the field block is 58 bytes; armcc rounds the struct to 60 bytes,
    -- so the array stride is 60 (fields stay at the unrounded offsets).
    -- member.status stays raw on the RAM struct; statusToStr() converts it to
    -- the explicit wire strings at serialize time.
    -- KEEP IN SYNC with struct P2BattleState in include/p2_bridge.h:
    -- the doubles refactor moved partyData from o+212 to o+260 (the mon2
    -- blocks now occupy o+212..o+259).
    state.partyData = {}
    local pdBase = o + 260
    for i = 0, 5 do
        local bo = pdBase + (i * 60)
        local m = {}
        m.species   = read16(bo + 0)
        m.level     = read8(bo + 2)
        m.gender    = read8(bo + 3)
        m.curHP     = read16(bo + 4)
        m.maxHP     = read16(bo + 6)
        m.status    = read16(bo + 8)
        m.stats = {}
        for s = 0, 5 do m.stats[s + 1] = read16(bo + 10 + (s * 2)) end
        m.moves = {}
        for s = 0, 3 do m.moves[s + 1] = read16(bo + 22 + (s * 2)) end
        m.pp = {}
        for s = 0, 3 do m.pp[s + 1] = read8(bo + 30 + s) end
        m.ppMax = {}
        for s = 0, 3 do m.ppMax[s + 1] = read8(bo + 34 + s) end
        m.types = {}
        for s = 0, 3 do m.types[s + 1] = read8(bo + 38 + s) end
        m.powers = {}
        for s = 0, 3 do m.powers[s + 1] = read16(bo + 42 + (s * 2)) end
        m.accuracy = {}
        for s = 0, 3 do m.accuracy[s + 1] = read16(bo + 50 + (s * 2)) end
        state.partyData[i + 1] = m
    end

    return state
end

-- Helper to serialize table into simple JSON
local function serializeJSON(state)
    local movesArr = "[" .. table.concat(state.p2Moves, ",") .. "]"
    local ppArr = "[" .. table.concat(state.p2PP, ",") .. "]"
    local partySpecArr = "[" .. table.concat(state.p2PartySpecies, ",") .. "]"
    local partyMaxArr = "[" .. table.concat(state.p2PartyMaxHP, ",") .. "]"
    local partyHpArr = "[" .. table.concat(state.p2PartyHP, ",") .. "]"
    local itemsArr = "[" .. table.concat(state.availableItems, ",") .. "]"
    local moves2Arr = "[" .. table.concat(state.p2Moves2, ",") .. "]"
    local pp2Arr = "[" .. table.concat(state.p2PP2, ",") .. "]"
    local msg = state.lastMessage:gsub('["\\]', " ")

    local pdParts = {}
    for i = 1, 6 do
        local m = state.partyData[i]
        local stats   = "[" .. table.concat(m.stats, ",") .. "]"
        local moves   = "[" .. table.concat(m.moves, ",") .. "]"
        local pp      = "[" .. table.concat(m.pp, ",") .. "]"
        local ppMax   = "[" .. table.concat(m.ppMax, ",") .. "]"
        local types   = "[" .. table.concat(m.types, ",") .. "]"
        local powers  = "[" .. table.concat(m.powers, ",") .. "]"
        local accuracy = "[" .. table.concat(m.accuracy, ",") .. "]"
        pdParts[i] = string.format(
            '{"species":%d,"level":%d,"gender":%d,"curHP":%d,"maxHP":%d,"status":"%s","stats":%s,"moves":%s,"pp":%s,"ppMax":%s,"types":%s,"powers":%s,"accuracy":%s}',
            m.species, m.level, m.gender, m.curHP, m.maxHP, statusToStr(m.status),
            stats, moves, pp, ppMax, types, powers, accuracy)
    end
    local partyDataArr = "[" .. table.concat(pdParts, ",") .. "]"

    return string.format(
        '{"type":"state","waiting":%d,"msgSequenceId":%d,"battleEnded":%d,"isDoubleBattle":%d,"forceSwitch":%d,"p2MonIndex":%d,"p2MonIndex2":%d,"p2StatusCond":"%s","p2StatusCond2":"%s","p2MonSpecies":%d,"p2MonSpecies2":%d,"p2MonCurrentHP":%d,"p2MonMaxHP":%d,"p2MonCurrentHP2":%d,"p2MonMaxHP2":%d,"p2Moves":%s,"p2Moves2":%s,"p2PP":%s,"p2PP2":%s,"p2PartySpecies":%s,"p2PartyMaxHP":%s,"p2PartyHP":%s,"p1MonSpecies":%d,"p1MonSpecies2":%d,"p1StatusCond":"%s","p1StatusCond2":"%s","p1MonCurrentHP":%d,"p1MonMaxHP":%d,"p1MonCurrentHP2":%d,"p1MonMaxHP2":%d,"p1PartyAlive":%d,"turnCount":%d,"p1Level":%d,"p2Level":%d,"p2Level2":%d,"p1Gender":%d,"p2Gender":%d,"p2Gender2":%d,"p1Level2":%d,"p1Gender2":%d,"p1BattlerId":%d,"p1BattlerId2":%d,"availableItems":%s,"partyData":%s,"lastMessage":"%s"}',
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
        itemsArr,
        partyDataArr,
        msg
    )
end

-- Handle incoming commands from server/browser
local function parseIncomingLine(line)
    console:log("P2 Bridge Lua Received: " .. line)

    -- Poll request (sent when a browser connects): re-broadcast the CURRENT
    -- state on the next frame so the browser gets a fresh, non-replayed
    -- snapshot instead of trusting a stale cached one.
    if line:find('"type"%s*:%s*"poll"') then
        lastSentTurnState = nil
        console:log("P2 Bridge Lua: poll received - will re-broadcast current state")
        return
    end

    -- Extract action fields (targetPartyIndex defaults to 0xFF = active mon,
    -- itemId defaults to 0 = trust the bag slot index; moveTarget defaults to
    -- 0xFF = auto target in double battles)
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

        -- Report to the SERVER (not just the mGBA console) so failures are
        -- visible in the server log: the console is a separate window and
        -- silent when unattended.
        local function reportToServer(jsonLine)
            if sock and connected then
                pcall(sock.send, sock, jsonLine .. "\n")
            end
        end

        -- pcall-protect the RAM writes: if ANYTHING here errors (bad
        -- address, wrong memory domain, nil value), the game would freeze
        -- forever at waiting=1 with no trace - instead surface the error.
        local okApply, errApply = pcall(function()
            local actSeq = ((tonumber(actionSeqCounter) or 0) + 1) & 0xFF
            actionSeqCounter = actSeq
            write8(ADDR_ACTION + 0, aType)
            write8(ADDR_ACTION + 1, aIdx)
            write8(ADDR_ACTION + 2, aTgt)
            write8(ADDR_ACTION + 3, aTgt2)
            write16(ADDR_ACTION + 4, aItem)
            write8(ADDR_ACTION + 6, actSeq)

            -- Clear gP2WaitingForInput to resume GBA logic
            write8(ADDR_WAITING, 0)
            console:log(string.format("P2 Action Applied to GBA RAM: type=%d, index=%d, target=%d, moveTarget=%d, itemId=%d, seq=%d. Set waiting=0.", aType, aIdx, aTgt, aTgt2, aItem, actSeq))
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

    -- Event-driven broadcast: send when the GBA is waiting for P2 input
    -- (decision point) OR when a new battle message was captured mid-turn
    -- (msgSequenceId bumped by the C bridge). Identical payloads are still
    -- suppressed, so repeated polls never flood the log.
    local isWaiting = read8(ADDR_WAITING)
    local curSeq = read16(ADDR_STATE + 200)
    local seqChanged = curSeq ~= lastMsgSeq

    if isWaiting == 1 or seqChanged then
        if isWaiting == 1 then
            framesNoSignal = 0
        end
        lastMsgSeq = curSeq
        local state = readBattleState()
        state.waiting = isWaiting
        local jsonPayload = serializeJSON(state)

        -- Send state payload when it changed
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
