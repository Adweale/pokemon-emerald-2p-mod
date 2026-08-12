/*
 * Pokeemerald P2 Mod - Frontend App JS
 * Handles WebSocket connection to server, live opponent POV rendering, move selection, and party switching.
 */

// Simple PokeAPI species name and sprite mappings
const SPECIES_NAMES = {
    0: "---",
    252: "Treecko", 253: "Grovyle", 254: "Sceptile",
    255: "Torchic", 256: "Combusken", 257: "Blaziken",
    258: "Mudkip", 259: "Marshtomp", 260: "Swampert",
    1: "Bulbasaur", 4: "Charmander", 7: "Squirtle", 25: "Pikachu"
};

const MOVE_NAMES = {
    0: "-",
    1: "Pound", 33: "Tackle", 45: "Growl", 52: "Ember", 55: "Water Gun",
    71: "Absorb", 85: "Thunderbolt", 98: "Quick Attack", 129: "Swift"
};

let ws = null;
let currentBattleState = null;
let isWaitingForTurn = false;

// DOM Elements
const connStatus = document.getElementById('connection-status');
const statusText = document.getElementById('status-text');
const turnBanner = document.getElementById('turn-banner');
const bannerText = document.getElementById('banner-text');

const p1Name = document.getElementById('p1-mon-name');
const p1Status = document.getElementById('p1-status');
const p1HpBar = document.getElementById('p1-hp-bar');
const p1HpText = document.getElementById('p1-hp-text');
const p1Sprite = document.getElementById('p1-sprite');

const p2Name = document.getElementById('p2-mon-name');
const p2Status = document.getElementById('p2-status');
const p2HpBar = document.getElementById('p2-hp-bar');
const p2HpText = document.getElementById('p2-hp-text');
const p2Sprite = document.getElementById('p2-sprite');

const controlsSection = document.getElementById('controls-section');
const moveGrid = document.getElementById('move-grid');
const togglePartyBtn = document.getElementById('toggle-party-btn');
const partyModal = document.getElementById('party-modal');
const closePartyBtn = document.getElementById('close-party-btn');
const partyGrid = document.getElementById('party-grid');

function connectWebSocket() {
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${wsProtocol}//${window.location.hostname}:8080`;

    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
        connStatus.className = 'status-indicator waiting';
        statusText.textContent = 'WAITING FOR mGBA...';
        console.log('[P2 Web] WebSocket connected to server, waiting for mGBA Lua bridge.');
    };

    ws.onclose = () => {
        connStatus.className = 'status-indicator disconnected';
        statusText.textContent = 'DISCONNECTED';
        console.log('[P2 Web] WebSocket disconnected. Retrying in 3s...');
        setTimeout(connectWebSocket, 3000);
    };

    ws.onerror = (err) => {
        console.error('[P2 Web] WebSocket error:', err);
    };

    ws.onmessage = (event) => {
        try {
            const data = JSON.parse(event.data);
            if (data.type === 'status') {
                if (data.mgbaConnected) {
                    connStatus.className = 'status-indicator connected';
                    statusText.textContent = 'mGBA CONNECTED';
                } else {
                    connStatus.className = 'status-indicator waiting';
                    statusText.textContent = 'WAITING FOR mGBA...';
                }
            } else if (data.type === 'state') {
                connStatus.className = 'status-indicator connected';
                statusText.textContent = 'mGBA CONNECTED';
                updateBattleUI(data);
            }
        } catch (e) {
            console.error('[P2 Web] Error parsing message:', e);
        }
    };
}

function getSpeciesName(speciesId, el) {
    if (!speciesId || speciesId === 0) return "None";
    const known = SPECIES_NAMES[speciesId];
    if (known) return known;
    // Unknown id: fetch the real name from PokeAPI and update the element when ready
    if (el) {
        fetch(`https://pokeapi.co/api/v2/pokemon-species/${speciesId}/`)
            .then(r => r.ok ? r.json() : null)
            .then(data => { if (data && data.names) {
                const en = data.names.find(n => n.language.name === 'en');
                if (en && el.textContent.startsWith('Pokemon #')) el.textContent = capName(en.name);
            } })
            .catch(() => {});
    }
    return `Pokemon #${speciesId}`;
}

function getMoveName(moveId, el) {
    if (!moveId || moveId === 0) return "---";
    const known = MOVE_NAMES[moveId];
    if (known) return known;
    if (el) {
        fetch(`https://pokeapi.co/api/v2/move/${moveId}/`)
            .then(r => r.ok ? r.json() : null)
            .then(data => { if (data && data.names) {
                const en = data.names.find(n => n.language.name === 'en');
                if (en && el.textContent.startsWith('Move #')) el.textContent = capName(en.name);
            } })
            .catch(() => {});
    }
    return `Move #${moveId}`;
}

function capName(name) {
    return name.charAt(0).toUpperCase() + name.slice(1);
}

function renderBalls(el, aliveCount, total) {
    let html = '';
    for (let i = 0; i < total; i++) {
        html += `<span class="ball ${i < aliveCount ? '' : 'fainted'}" title="${i < aliveCount ? 'Alive' : 'Fainted'}"></span>`;
    }
    el.innerHTML = html;
}

function formatStatus(statusByte) {
    if (!statusByte || statusByte === 0) return { text: "", cls: "" };
    if ((statusByte & 0x7) !== 0) return { text: "PSN", cls: "status-psn" };
    if ((statusByte & 0x8) !== 0) return { text: "BRN", cls: "status-brn" };
    if ((statusByte & 0x10) !== 0) return { text: "PAR", cls: "status-par" };
    if ((statusByte & 0x20) !== 0) return { text: "SLP", cls: "status-slp" };
    if ((statusByte & 0x40) !== 0) return { text: "FRZ", cls: "status-frz" };
    return { text: "", cls: "" };
}

function updateBattleUI(state) {
    currentBattleState = state;
    isWaitingForTurn = true; // When state is received, it's P2's turn

    // Banner
    turnBanner.className = 'banner active';
    bannerText.textContent = 'YOUR TURN - SELECT AN ACTION!';
    controlsSection.classList.remove('disabled');

    // P2 Mon (Active Opponent POV)
    const p2Max = state.p2MonMaxHP > 0 ? state.p2MonMaxHP : 1;
    const p2Cur = Math.min(state.p2MonCurrentHP, p2Max);
    const p2HpPercent = Math.max(0, Math.min(100, (p2Cur / p2Max) * 100));

    p2Name.textContent = getSpeciesName(state.p2MonSpecies, p2Name);
    p2HpBar.style.width = p2HpPercent + '%';
    p2HpBar.style.backgroundColor = p2HpPercent > 50 ? '#22c55e' : p2HpPercent > 20 ? '#eab308' : '#ef4444';
    p2HpText.textContent = `${p2Cur} / ${p2Max}`;

    const p2St = formatStatus(state.p2StatusCond);
    p2Status.textContent = p2St.text;
    p2Status.className = `status-badge ${p2St.cls}`;

    if (state.p2MonSpecies > 0) {
        p2Sprite.src = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/back/${state.p2MonSpecies}.png`;
    }

    // P1 Mon (Player 1)
    const p1Max = state.p1MonMaxHP > 0 ? state.p1MonMaxHP : 1;
    const p1Cur = Math.min(state.p1MonCurrentHP, p1Max);
    const p1HpPercent = Math.max(0, Math.min(100, (p1Cur / p1Max) * 100));

    p1Name.textContent = getSpeciesName(state.p1MonSpecies, p1Name);
    p1HpBar.style.width = p1HpPercent + '%';
    p1HpBar.style.backgroundColor = p1HpPercent > 50 ? '#22c55e' : p1HpPercent > 20 ? '#eab308' : '#ef4444';
    // Opponent POV: hide the player's exact HP number (in-game you don't see it)
    p1HpText.textContent = 'HP Hidden';

    const p1St = formatStatus(state.p1StatusCond);
    p1Status.textContent = p1St.text;
    p1Status.className = `status-badge ${p1St.cls}`;

    if (state.p1MonSpecies > 0) {
        p1Sprite.src = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${state.p1MonSpecies}.png`;
    }

    // Party trays: pokeballs showing remaining Pokemon for both sides
    const p2Alive = (state.p2PartyHP || []).filter(h => h > 0).length;
    renderBalls(document.getElementById('p2-balls'), p2Alive, 6);
    renderBalls(document.getElementById('p1-balls'), state.p1PartyAlive || 0, 6);

    // Move Buttons
    const moveButtons = moveGrid.querySelectorAll('.move-btn');
    for (let i = 0; i < 4; i++) {
        const btn = moveButtons[i];
        const moveId = state.p2Moves[i];
        const pp = state.p2PP[i];

        if (moveId && moveId > 0) {
            btn.disabled = false;
            btn.querySelector('.move-name').textContent = getMoveName(moveId, btn.querySelector('.move-name'));
            btn.querySelector('.move-info').textContent = `PP ${pp}`;
        } else {
            btn.disabled = true;
            btn.querySelector('.move-name').textContent = '---';
            btn.querySelector('.move-info').textContent = 'PP -/-';
        }
    }
}

function sendAction(actionType, actionIndex) {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
        alert('Not connected to P2 Bridge Server!');
        return;
    }

    const payload = JSON.stringify({
        actionType: actionType, // 0 = Move, 1 = Switch
        actionIndex: actionIndex, // 0-3 for moves, 0-5 for party
        target: 0xFF
    });

    ws.send(payload);
    console.log('[P2 Web] Sent Action:', payload);

    // Disable controls immediately until next turn state arrives
    controlsSection.classList.add('disabled');
    turnBanner.className = 'banner waiting';
    bannerText.textContent = 'ACTION SENT - WAITING FOR NEXT TURN...';
    partyModal.classList.add('hidden');
}

// Event Listeners for Moves
moveGrid.querySelectorAll('.move-btn').forEach((btn, index) => {
    btn.addEventListener('click', () => {
        sendAction(0, index); // actionType 0 = Move
    });
});

// Party Modal Toggle
togglePartyBtn.addEventListener('click', () => {
    if (!currentBattleState) return;

    partyGrid.innerHTML = '';
    for (let i = 0; i < 6; i++) {
        const species = currentBattleState.p2PartySpecies[i];
        const hp = currentBattleState.p2PartyHP[i] || 0;
        // Active slot: use the exact u16 max HP from the battle mon;
        // other slots: byte is exact unless clamped at 255 (rare, high-level)
        let max = (currentBattleState.p2PartyMaxHP[i] || 0);
        if (i === currentBattleState.p2MonIndex && (currentBattleState.p2MonMaxHP || 0) > 0) {
            max = currentBattleState.p2MonMaxHP;
        }

        if (!species || species === 0) continue;

        const card = document.createElement('div');
        card.className = `party-slot-card ${hp === 0 ? 'disabled' : ''}`;

        const pct = max > 0 ? Math.max(0, Math.min(100, (hp / max) * 100)) : 0;

        const img = document.createElement('img');
        img.className = 'party-slot-sprite';
        img.src = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${species}.png`;
        img.alt = '';

        const infoBox = document.createElement('div');
        infoBox.className = 'party-slot-info';

        const nameEl = document.createElement('span');
        nameEl.className = 'party-slot-name';
        nameEl.textContent = getSpeciesName(species, nameEl);

        const barWrap = document.createElement('div');
        barWrap.className = 'mini-hp-bar-container';
        const barFill = document.createElement('div');
        barFill.className = 'mini-hp-bar-fill';
        barFill.style.width = pct + '%';
        barFill.style.backgroundColor = pct > 50 ? '#22c55e' : pct > 20 ? '#eab308' : '#ef4444';
        barWrap.appendChild(barFill);

        infoBox.appendChild(nameEl);
        infoBox.appendChild(barWrap);

        const hpText = document.createElement('span');
        hpText.className = 'party-slot-hp';
        hpText.textContent = `${hp}/${max > 0 ? max : '?'}`;

        card.appendChild(img);
        card.appendChild(infoBox);
        card.appendChild(hpText);

        if (hp > 0) {
            card.addEventListener('click', () => {
                sendAction(1, i); // actionType 1 = Switch
            });
        }

        partyGrid.appendChild(card);
    }

    partyModal.classList.remove('hidden');
});

closePartyBtn.addEventListener('click', () => {
    partyModal.classList.add('hidden');
});

// Initialize connection on load
connectWebSocket();
