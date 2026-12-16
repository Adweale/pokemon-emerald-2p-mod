/*
 * Pokeemerald P2 Mod - Frontend App JS
 * Static Gen 3 Showdown-style interface: arena view, move controls,
 * party switch drawer, and an integrated turn log.
 */

/* ---------- Static data ---------- */
// National dex -> lowercase Showdown sprite name (Gen 3 variants)
const NATIONAL_NAMES = {
    1:"bulbasaur",2:"ivysaur",3:"venusaur",4:"charmander",5:"charmeleon",6:"charizard",7:"squirtle",8:"wartortle",9:"blastoise",
    10:"caterpie",11:"metapod",12:"butterfree",13:"weedle",14:"kakuna",15:"beedrill",16:"pidgey",17:"pidgeotto",18:"pidgeot",
    19:"rattata",20:"raticate",21:"spearow",22:"fearow",23:"ekans",24:"arbok",25:"pikachu",26:"raichu",27:"sandshrew",28:"sandslash",
    29:"nidoranf",30:"nidorina",31:"nidoqueen",32:"nidoranm",33:"nidorino",34:"nidoking",35:"clefairy",36:"clefable",37:"vulpix",38:"ninetales",
    39:"jigglypuff",40:"wigglytuff",41:"zubat",42:"golbat",43:"oddish",44:"gloom",45:"vileplume",46:"paras",47:"parasect",48:"venonat",49:"venomoth",
    50:"diglett",51:"dugtrio",52:"meowth",53:"persian",54:"psyduck",55:"golduck",56:"mankey",57:"primeape",58:"growlithe",59:"arcanine",
    60:"poliwag",61:"poliwhirl",62:"poliwrath",63:"abra",64:"kadabra",65:"alakazam",66:"machop",67:"machoke",68:"machamp",69:"bellsprout",70:"weepinbell",
    71:"victreebel",72:"tentacool",73:"tentacruel",74:"geodude",75:"graveler",76:"golem",77:"ponyta",78:"rapidash",79:"slowpoke",80:"slowbro",
    81:"magnemite",82:"magneton",83:"farfetchd",84:"doduo",85:"dodrio",86:"seel",87:"dewgong",88:"grimer",89:"muk",90:"shellder",91:"cloyster",
    92:"gastly",93:"haunter",94:"gengar",95:"onix",96:"drowzee",97:"hypno",98:"krabby",99:"kingler",100:"voltorb",101:"electrode",
    102:"exeggcute",103:"exeggutor",104:"cubone",105:"marowak",106:"hitmonlee",107:"hitmonchan",108:"lickitung",109:"koffing",110:"weezing",
    111:"rhyhorn",112:"rhydon",113:"chansey",114:"tangela",115:"kangaskhan",116:"horsea",117:"seadra",118:"goldeen",119:"seaking",120:"staryu",121:"starmie",
    122:"mr.mime",123:"scyther",124:"jynx",125:"electabuzz",126:"magmar",127:"pinsir",128:"tauros",129:"magikarp",130:"gyarados",131:"lapras",
    132:"ditto",133:"eevee",134:"vaporeon",135:"jolteon",136:"flareon",137:"porygon",138:"omanyte",139:"omastar",140:"kabuto",141:"kabutops",
    142:"aerodactyl",143:"snorlax",144:"articuno",145:"zapdos",146:"moltres",147:"dratini",148:"dragonair",149:"dragonite",150:"mewtwo",151:"mew",
    152:"chikorita",153:"bayleef",154:"meganium",155:"cyndaquil",156:"quilava",157:"typhlosion",158:"totodile",159:"croconaw",160:"feraligatr",
    161:"sentret",162:"furret",163:"hoothoot",164:"noctowl",165:"ledyba",166:"ledian",167:"spinarak",168:"ariados",169:"crobat",170:"chinchou",171:"lanturn",
    172:"pichu",173:"cleffa",174:"igglybuff",175:"togepi",176:"togetic",177:"natu",178:"xatu",179:"mareep",180:"flaaffy",181:"ampharos",
    182:"bellossom",183:"marill",184:"azumarill",185:"sudowoodo",186:"politoed",187:"hoppip",188:"skiploom",189:"jumpluff",190:"aipom",191:"sunkern",192:"sunflora",
    193:"yanma",194:"wooper",195:"quagsire",196:"espeon",197:"umbreon",198:"murkrow",199:"slowking",200:"misdreavus",201:"unown",202:"wobbuffet",203:"girafarig",
    204:"pineco",205:"forretress",206:"dunsparce",207:"gligar",208:"steelix",209:"snubbull",210:"granbull",211:"qwilfish",212:"scizor",213:"shuckle",
    214:"heracross",215:"sneasel",216:"teddiursa",217:"ursaring",218:"sluggish",219:"magcargo",220:"swinub",221:"piloswine",222:"corsola",223:"remoraid",224:"octillery",
    225:"delibird",226:"mantine",227:"skarmory",228:"houndour",229:"houndoom",230:"kingdra",231:"phanpy",232:"donphan",233:"porygon2",234:"stantler",235:"smeargle",
    236:"tyrogue",237:"hitmontop",238:"smoochum",239:"elekid",240:"magby",241:"miltank",242:"blissey",243:"raikou",244:"entei",245:"suicune",246:"larvitar",
    247:"pupitar",248:"tyranitar",249:"lugia",250:"ho-oh",251:"celebi",
    252:"treecko",253:"grovyle",254:"sceptile",255:"torchic",256:"combusken",257:"blaziken",258:"mudkip",259:"marshtomp",260:"swampert",
    261:"poochyena",262:"mightyena",263:"zigzagoon",264:"linoone",265:"wurmple",266:"silcoon",267:"beautifly",268:"cascoon",269:"dustox",
    270:"lotad",271:"lombre",272:"ludicolo",273:"seedot",274:"nuzleaf",275:"shiftry",276:"taillow",277:"swellow",278:"wingull",279:"pelipper",
    280:"ralts",281:"kirlia",282:"gardevoir",283:"surskit",284:"masquerain",285:"shroomish",286:"breloom",287:"slakoth",288:"vigoroth",289:"slaking",
    290:"nincada",291:"ninjask",292:"shedinja",293:"whismur",294:"loudred",295:"exploud",296:"makuhita",297:"hariyama",298:"azurill",299:"nosepass",
    300:"skitty",301:"delcatty",302:"sableye",303:"mawile",304:"aron",305:"lairon",306:"aggron",307:"meditite",308:"medicham",309:"electrike",310:"manectric",
    311:"plusle",312:"minun",313:"volbeat",314:"illumise",315:"roselia",316:"gulpin",317:"swalot",318:"carvanha",319:"sharpedo",320:"wailmer",321:"wailord",
    322:"numel",323:"camerupt",324:"torkoal",325:"spoink",326:"grumpig",327:"spinda",328:"trapinch",329:"vibrava",330:"flygon",331:"cacnea",332:"cacturne",
    333:"swablu",334:"altaria",335:"zangoose",336:"seviper",337:"lunatone",338:"solrock",339:"barboach",340:"whiscash",341:"corphish",342:"crawdaunt",
    343:"baltoy",344:"claydol",345:"lileep",346:"cradily",347:"anorith",348:"armaldo",349:"feebas",350:"milotic",351:"castform",352:"kecleon",
    353:"shuppet",354:"banette",355:"duskull",356:"dusclops",357:"tropius",358:"chimecho",359:"absol",360:"wynaut",361:"snorunt",362:"glalie",
    363:"spheal",364:"sealeo",365:"walrein",366:"clamperl",367:"huntail",368:"gorebyss",369:"relicanth",370:"luvdisc",371:"bagon",372:"shelgon",
    373:"salamence",374:"beldum",375:"metang",376:"metagross",377:"regirock",378:"regice",379:"registeel",380:"latias",381:"latios",382:"kyogre",
    383:"groudon",384:"rayquaza",385:"jirachi",386:"deoxys"
};

const TYPE_COLORS = {
    normal: "#a8a878", fire: "#f08030", water: "#6890f0", electric: "#f8d030", grass: "#78c850",
    ice: "#98d8d8", fighting: "#c03028", poison: "#a040a0", ground: "#e0c068", flying: "#a890f0",
    psychic: "#f85888", bug: "#a8b820", rock: "#b8a038", ghost: "#705898", dragon: "#7038f8",
    dark: "#705848", steel: "#b8b8d0", fairy: "#ee99ac"
};

// Move type cache: moveId -> typeName
const MOVE_TYPE_CACHE = {};

let ws = null;
let currentBattleState = null;
let prevBattleState = null;
let lastLoggedTurn = -1;
let lastSeenSeq = -1; // last msgSequenceId consumed by the log
let p2WaitingForInput = false; // double-click lock: TRUE only while the GBA waits for our action
let pendingActionTimer = null; // watchdog: re-arms the controls if an action is never ACKed

/* ---------- DOM ---------- */
const $ = id => document.getElementById(id);
const connEl = $('conn');
const statusText = $('status-text');
const p1Name = $('p1-name'), p1Gender = $('p1-gender'), p1Status = $('p1-status');
const p1HpBar = $('p1-hp-bar'), p1Sprite = $('p1-sprite'), p1Level = $('p1-level');
const p2Name = $('p2-name'), p2Gender = $('p2-gender'), p2Status = $('p2-status');
const p2HpBar = $('p2-hp-bar'), p2HpText = $('p2-hp-text'), p2Sprite = $('p2-sprite');
const p2Level = $('p2-level');
const arenaEl = document.querySelector('.arena');
const p1Card = document.querySelector('.p1-card'), p2Card = document.querySelector('.p2-card');
const p1bCard = document.querySelector('.p1-card2'), p2bCard = document.querySelector('.p2-card2');
const p1bPlatform = document.querySelector('.p1-platform2'), p2bPlatform = document.querySelector('.p2-platform2');
const p1bName = $('p1b-name'), p1bGender = $('p1b-gender'), p1bStatus = $('p1b-status');
const p1bHpBar = $('p1b-hp-bar'), p1bLevel = $('p1b-level');
const p2bName = $('p2b-name'), p2bGender = $('p2b-gender'), p2bStatus = $('p2b-status');
const p2bHpBar = $('p2b-hp-bar'), p2bHpText = $('p2b-hp-text'), p2bLevel = $('p2b-level');
const p1bSprite = $('p1b-sprite'), p2bSprite = $('p2b-sprite');
const turnBanner = $('turn-banner');
const controlsSection = $('controls-section');
const moveGrid = $('move-grid');
const partyToggle = $('party-toggle');
const partyDrawer = $('party-drawer');
const partyGrid = $('party-grid');
const bagToggle = $('bag-toggle');
const bagDrawer = $('bag-drawer');
const bagGrid = $('bag-grid');
const forfeitBtn = $('forfeit-btn');
const forfeitModal = $('forfeit-modal');
const btnCancelForfeit = $('btn-cancel-forfeit');
const btnConfirmForfeit = $('btn-confirm-forfeit');
const logFeed = $('log-feed');
const targetSelectModal = $('target-select-modal');
const targetModalTitle = $('target-modal-title');
const targetModalItem = $('target-modal-item');
const targetSelectList = $('target-select-list');
const btnCancelTarget = $('btn-cancel-target');
const moveTargetModal = $('move-target-modal');
const moveTargetTitle = $('move-target-title');
const moveTargetList = $('move-target-list');
const btnCancelMoveTarget = $('btn-cancel-move-target');
const pokemonInfoModal = $('pokemon-info-modal');
const pokemonInfoBody = $('pokemon-info-body');
const btnClosePokemonInfo = $('btn-close-pokemon-info');
const moveTooltip = $('move-tooltip');

/* ---------- Helpers ---------- */
function speciesName(id) {
    const n = NATIONAL_NAMES[id];
    if (n) return n.charAt(0).toUpperCase() + n.slice(1);
    return null;
}

function getSpeciesName(speciesId, el) {
    if (!speciesId || speciesId === 0) return "None";
    const known = speciesName(speciesId);
    if (known) return known;
    if (el) {
        fetch(`https://pokeapi.co/api/v2/pokemon-species/${speciesId}/`)
            .then(r => r.ok ? r.json() : null)
            .then(data => {
                if (data && data.names) {
                    const en = data.names.find(n => n.language.name === 'en');
                    if (en && el.textContent.startsWith('Pokemon #')) el.textContent = capName(en.name);
                }
            })
            .catch(() => {});
    }
    return `Pokemon #${speciesId}`;
}

function spriteUrl(speciesId, back) {
    const n = NATIONAL_NAMES[speciesId];
    if (n) {
        return `https://play.pokemonshowdown.com/sprites/gen3${back ? '-back' : ''}/${n}.png`;
    }
    return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${back ? 'back/' : ''}${speciesId}.png`;
}

function setSprite(imgEl, speciesId, back) {
    if (!speciesId || speciesId === 0) { imgEl.removeAttribute('src'); return; }
    const n = NATIONAL_NAMES[speciesId];
    if (n) {
        imgEl.onerror = () => {
            imgEl.onerror = null;
            imgEl.src = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${back ? 'back/' : ''}${speciesId}.png`;
        };
        imgEl.src = spriteUrl(speciesId, back);
    } else {
        imgEl.onerror = null;
        imgEl.src = spriteUrl(speciesId, back);
    }
}

function genderText(genderByte) {
    if (genderByte === 0) return '♂';
    if (genderByte === 0xFE) return '♀';
    return '';
}

function moveTypeName(moveId) {
    if (MOVE_TYPE_CACHE[moveId]) return MOVE_TYPE_CACHE[moveId];
    MOVE_TYPE_CACHE[moveId] = 'loading';
    fetch(`https://pokeapi.co/api/v2/move/${moveId}/`)
        .then(r => r.ok ? r.json() : null)
        .then(data => {
            if (data && data.type && data.type.name) {
                MOVE_TYPE_CACHE[moveId] = data.type.name;
                highlightMoveTypes();
            } else {
                MOVE_TYPE_CACHE[moveId] = null;
            }
        })
        .catch(() => { MOVE_TYPE_CACHE[moveId] = null; });
    return null;
}

function highlightMoveTypes() {
    const state = currentBattleState;
    if (!state) return;
    const btns = moveGrid.querySelectorAll('.move-btn');
    for (let i = 0; i < 4; i++) {
        const moveId = state.p2Moves[i];
        const typeEl = btns[i].querySelector('.move-type');
        const t = moveId ? MOVE_TYPE_CACHE[moveId] : null;
        if (t && t !== 'loading') {
            typeEl.textContent = t;
            typeEl.style.background = TYPE_COLORS[t] || '#94a3b8';
        } else if (t === 'loading') {
            typeEl.textContent = '';
        }
    }
}

function capName(name) {
    return name.charAt(0).toUpperCase() + name.slice(1);
}

function hpColor(pct) {
    return pct > 50 ? '#22c55e' : pct > 20 ? '#eab308' : '#ef4444';
}

// Status conditions arrive as explicit strings ("SLP"/"PSN"/"BRN"/"FRZ"/
// "PAR"/"NONE") - the bridge maps the Gen 3 STATUS1_* bitmask, so the
// browser never does raw bitwise shifts on the status byte.
function formatStatus(status) {
    const s = String(status || '').toUpperCase();
    if (!s || s === 'NONE' || s === '0') return { text: "", cls: "" };
    return { text: s, cls: 'status-' + s.toLowerCase() };
}

const STATUS_NAMES = [
    { code: 'PSN', name: 'Poisoned' },
    { code: 'BRN', name: 'Burned' },
    { code: 'PAR', name: 'Paralyzed' },
    { code: 'SLP', name: 'Asleep' },
    { code: 'FRZ', name: 'Frozen' }
];

/* ---------- Log ---------- */
function logTurnHeader(turn) {
    const div = document.createElement('div');
    div.className = 'turn-head';
    div.textContent = `--- Turn ${turn} ---`;
    logFeed.appendChild(div);
}

function logLine(text, cls) {
    const div = document.createElement('div');
    div.className = `log-line ${cls || ''}`.trim();
    div.textContent = text;
    logFeed.appendChild(div);
    logFeed.scrollTop = logFeed.scrollHeight;
}

function logSwitch(prevSpecies, newSpecies, side) {
    const p = side === 'P2' ? 'P2' : "P1";
    const prevName = speciesName(prevSpecies) || `Pokemon #${prevSpecies}`;
    const newName = speciesName(newSpecies) || `Pokemon #${newSpecies}`;
    if (prevSpecies) {
        logLine(`${p} withdrew ${prevName}! ${p} sent out ${newName}!`, 'switch');
    } else {
        logLine(`${p} sent out ${newName}!`, 'switch');
    }
}

function diffStatus(prev, cur, name) {
    if (prev === cur) return;
    if (cur && cur !== 'NONE') {
        const s = STATUS_NAMES.find(x => x.code === cur);
        if (s) logLine(`${name} was ${s.name}!`, 'status');
    }
}

function diffHp(prevHp, newHp, maxHp, name, side) {
    if (maxHp <= 0) return;
    const delta = prevHp - newHp;
    if (delta <= 0) return;
    const pct = Math.max(1, Math.min(99, Math.round((delta / maxHp) * 100)));
    if (side === 'P2') {
        logLine(`${name} lost ${pct}% of its health!`, 'damage');
    } else {
        logLine(`${name} took ${pct}% damage!`, 'damage');
    }
}

function clearLog() {
    while (logFeed.firstChild) logFeed.removeChild(logFeed.firstChild);
}

// Escape a species name for safe use inside a RegExp (e.g. "Mr. Mime")
function escapeRegex(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Flip battle text captured from the game (written from Player 1's POV) so it
// reads correctly from Player 2's side of the arena:
//  - "The opposing [P2 Mon]" / "Foe [P2 Mon]" -> bare "[P2 Mon]" (P2's own mon)
//  - bare "[P1 Mon]"                           -> "The opposing [P1 Mon]" (enemy)
// Gen 3 spells the enemy prefix "Foe"; normalize it first so one rule covers
// both spellings. Species names are regex-escaped and guarded so substrings
// can't collide ("Mew" must not touch "Mewtwo", name-final ♀/♂ must match).
function formatMessageForP2(rawMessage, p1Species, p2Species) {
    if (!rawMessage) return '';
    if (!p1Species || !p2Species || p1Species === p2Species) return rawMessage;

    let formatted = rawMessage;

    // "You" in the game text always means Player 1 - rephrase P1's send-out
    // line so the flip below can't produce "You sent out The opposing Mudkip!"
    formatted = formatted.replace(/^You sent out (.+)!$/i, '$1 was sent out!');

    const p1 = escapeRegex(p1Species);
    const p2 = escapeRegex(p2Species);
    const endGuard = '(?!\\w)';

    formatted = formatted.replace(new RegExp(`\\bFoe (${p2})${endGuard}`, 'gi'), 'The opposing $1');

    // 1. P2's own mon, addressed as the enemy - strip the prefix
    formatted = formatted.replace(new RegExp(`The opposing (${p2})${endGuard}`, 'gi'), '$1');

    // 2. P1's mon without a prefix - add it (never double-prefix)
    formatted = formatted.replace(new RegExp(`(?<!The opposing )\\b(${p1})${endGuard}`, 'gi'), 'The opposing $1');

    return formatted;
}

function appendTurnLog(state) {
    // New battle detection: the C bridge zeroes gBattleResults.battleTurnCounter
    // at battle start, so a turn count LOWER than the last seen = fresh battle.
    // Drop the previous battle's log instead of letting it linger.
    if (state.turnCount && lastLoggedTurn > 0 && state.turnCount < lastLoggedTurn) {
        clearLog();
        lastLoggedTurn = 0;
    }

    // Turn headers - driven ONLY by the C bridge's per-battle turn counter,
    // which is zeroed by P2Bridge_Init at battle start and incremented by the
    // engine once per full turn. Intro/send-out lines arrive while it is 0
    // (no header), and the first NEW message of turn N carries turnCount=N,
    // so "--- Turn N ---" lands at the same spot for every turn (including
    // Turn 1).
    if (state.turnCount > 0 && state.turnCount !== lastLoggedTurn) {
        logTurnHeader(state.turnCount);
        lastLoggedTurn = state.turnCount;
    }

    const prev = prevBattleState;

    const name1 = speciesName(state.p1MonSpecies) || `Pokemon #${state.p1MonSpecies}`;
    const name2 = speciesName(state.p2MonSpecies) || `Pokemon #${state.p2MonSpecies}`;
    const p1PovName = speciesName(state.p1MonSpecies) || '';
    const p2PovName = speciesName(state.p2MonSpecies) || '';

    // Game battle text (captured by the C bridge) is written from P1's POV.
    // Flip it so P2's own mon is addressed by name and P1's reads as the enemy.
    const rawGameText = state.lastMessage ? state.lastMessage.trim() : '';
    const gameText = formatMessageForP2(rawGameText, p1PovName, p2PovName);
    // Log EVERY message the engine printed (the C bridge bumps
    // msgSequenceId per render, so repeated identical banners - e.g. the
    // same move used twice - are separate lines, never content-deduped).
    const gameChanged = rawGameText.length > 0;
    const hasSwitchText = /sent out|withdrew|went back/i.test(gameText);
    const hasStatusText = /poisoned|burned|paralyzed|asleep|frozen|cured|healed/i.test(gameText);
    if (gameChanged) {
        logLine(annotateMoveTarget(gameText, rawGameText, state), 'atk');
    }

    // Names for synthesized log lines - same P2 POV rule
    const povName1 = formatMessageForP2(name1, p1PovName, p2PovName);
    const povName2 = formatMessageForP2(name2, p1PovName, p2PovName);

    // Species changes (skip if the game already narrated the switch)
    const p2Switched = prev && prev.p2MonSpecies && state.p2MonSpecies && prev.p2MonSpecies !== state.p2MonSpecies;
    const p1Switched = prev && prev.p1MonSpecies && state.p1MonSpecies && prev.p1MonSpecies !== state.p1MonSpecies;
    if (p2Switched && !hasSwitchText) logSwitch(prev.p2MonSpecies, state.p2MonSpecies, 'P2');
    if (p1Switched && !hasSwitchText) logSwitch(prev.p1MonSpecies, state.p1MonSpecies, 'P1');

    // Damage taken by P1 (the main player) this frame
    let p1DamagePct = 0;
    if (prev && !p1Switched && state.p1MonCurrentHP < prev.p1MonCurrentHP && state.p1MonMaxHP > 0) {
        p1DamagePct = Math.max(1, Math.min(99, Math.round(((prev.p1MonCurrentHP - state.p1MonCurrentHP) / state.p1MonMaxHP) * 100)));
    }

    // HP deltas (only processed on confirmed new messages, so no flooding)
    if (prev && !p2Switched && prev.p2MonCurrentHP !== state.p2MonCurrentHP) {
        if (state.p2MonCurrentHP < prev.p2MonCurrentHP) {
            diffHp(prev.p2MonCurrentHP, state.p2MonCurrentHP, state.p2MonMaxHP, povName2, 'P2');
        } else {
            const pct = Math.max(1, Math.min(99, Math.round(((state.p2MonCurrentHP - prev.p2MonCurrentHP) / state.p2MonMaxHP) * 100)));
            logLine(`${povName2} regained ${pct}% of its health!`, 'status');
        }
    }
    if (prev && !p1Switched && p1DamagePct > 0) {
        logLine(`${povName1} took ${p1DamagePct}% damage!`, 'damage');
    }

    // Status transitions (skip if the game already narrated it)
    if (prev) {
        if (!hasStatusText) {
            diffStatus(prev.p2StatusCond || 'NONE', state.p2StatusCond || 'NONE', povName2);
            diffStatus(prev.p1StatusCond || 'NONE', state.p1StatusCond || 'NONE', povName1);
        }
    }
}

/* ---------- UI update ---------- */
function renderBalls(el, aliveCount, total) {
    let html = '';
    for (let i = 0; i < total; i++) {
        html += `<span class="ball ${i < aliveCount ? '' : 'fainted'}" title="${i < aliveCount ? 'Alive' : 'Fainted'}"></span>`;
    }
    el.innerHTML = html;
}

function renderPartyDrawer() {
    const state = currentBattleState;
    partyGrid.innerHTML = '';

    // Forced switch (a mon fainted or was forced out): banner + only the
    // living non-active cards are clickable, which is exactly what the
    // switch action needs.
    if (state.forceSwitch) {
        const note = document.createElement('div');
        note.className = 'bag-empty';
        note.textContent = 'YOUR POKEMON FAINTED - CHOOSE A REPLACEMENT';
        partyGrid.appendChild(note);
    }

    for (let i = 0; i < 6; i++) {
        const species = state.p2PartySpecies[i];
        const hp = state.p2PartyHP[i] || 0;
        let max = (state.p2PartyMaxHP[i] || 0);
        if (i === state.p2MonIndex && (state.p2MonMaxHP || 0) > 0) {
            max = state.p2MonMaxHP;
        }
        if (i === state.p2MonIndex2 && (state.p2MonMaxHP2 || 0) > 0) {
            max = state.p2MonMaxHP2;
        }
        if (!species || species === 0) continue;

        const active = (i === state.p2MonIndex || i === state.p2MonIndex2);
        const card = document.createElement('div');
        card.className = `party-slot-card ${(hp === 0 || active) ? 'disabled' : ''}`;

        const pct = max > 0 ? Math.max(0, Math.min(100, (hp / max) * 100)) : 0;
        const nameEl = document.createElement('span');
        nameEl.className = 'party-slot-name';
        nameEl.textContent = getSpeciesName(species, nameEl);

        const img = document.createElement('img');
        img.className = 'party-slot-sprite';
        img.alt = '';
        setSprite(img, species, false);

        const barWrap = document.createElement('div');
        barWrap.className = 'mini-hp-bar-container';
        const barFill = document.createElement('div');
        barFill.className = 'mini-hp-bar-fill';
        barFill.style.width = pct + '%';
        barFill.style.backgroundColor = hpColor(pct);
        barWrap.appendChild(barFill);

        const hpText = document.createElement('span');
        hpText.className = 'party-slot-hp';
        hpText.textContent = active ? 'IN BATTLE' : `${hp}/${max > 0 ? max : '?'}`;

        const infoBtn = document.createElement('button');
        infoBtn.className = 'party-info-btn';
        infoBtn.title = 'Inspect party member';
        infoBtn.textContent = 'ℹ';
        infoBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            showPokemonInfo(i);
        });

        card.appendChild(img);
        card.appendChild(nameEl);
        card.appendChild(infoBtn);
        card.appendChild(barWrap);
        card.appendChild(hpText);

        if (hp > 0 && !active) {
            card.addEventListener('click', () => sendAction(1, i));
        }
        partyGrid.appendChild(card);
    }
}

function renderBag() {
    const state = currentBattleState;
    if (!state) return;
    bagGrid.innerHTML = '';
    const items = (state.availableItems || []).filter(id => id && id > 0);
    if (items.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'bag-empty';
        empty.textContent = 'Opponent bag is empty.';
        bagGrid.appendChild(empty);
        return;
    }

    const counts = {};
    for (const id of items) counts[id] = (counts[id] || 0) + 1;

    for (const id of Object.keys(counts).map(Number)) {
        const card = document.createElement('div');
        card.className = `bag-item-card ${p2WaitingForInput ? '' : 'disabled'}`;

        const nameEl = document.createElement('span');
        nameEl.className = 'bag-item-name';
        nameEl.textContent = getItemName(id, nameEl);

        const qtyEl = document.createElement('span');
        qtyEl.className = 'bag-item-qty';
        qtyEl.textContent = counts[id] > 1 ? `(x${counts[id]})` : '';

        card.appendChild(nameEl);
        card.appendChild(qtyEl);
        if (p2WaitingForInput) {
            card.addEventListener('click', () => {
                // Resolve the slot against the RAW availableItems array (not
                // the deduped `items` list): a duplicate item card must map
                // to the first LIVE slot carrying that item id, otherwise
                // every copy always resolves to slot 0 and becomes unusable
                // once that slot is consumed by the C bridge.
                const itemSlot = state.availableItems.indexOf(id);
                if (itemSlot < 0) return;
                if (itemIsTargetable(id)) {
                    showTargetSelect(itemSlot, id);
                } else {
                    sendAction(2, itemSlot, { itemId: id });
                }
            });
        }
        bagGrid.appendChild(card);
    }
}

/* ---------- Party inspection & item target modals ---------- */

// Gen 3 type ids -> Showdown names (constants/pokemon.h TYPE_* order)
const GEN3_TYPES = {
    0: "normal", 1: "fighting", 2: "flying", 3: "poison", 4: "ground",
    5: "rock", 6: "bug", 7: "ghost", 8: "steel", 10: "fire", 11: "water",
    12: "grass", 13: "electric", 14: "psychic", 15: "ice", 16: "dragon", 17: "dark"
};

function getTypeName(typeId) {
    return GEN3_TYPES[typeId] || null;
}

function targetValidForClass(cls, t) {
    switch (cls) {
        case 'heal': return t.hp < t.maxHp;
        case 'revive': return t.hp === 0;
        case 'fullRestore': return t.hp < t.maxHp || (t.status && t.status !== 'NONE');
        case 'cure': return !!(t.status && t.status !== 'NONE');
        case 'pp': return t.ppUsed !== false;
    }
    return false;
}

function buildTargetRow(slotIdx, member, isActive, valid) {
    const state = currentBattleState;
    const hp = isActive ? (state.p2MonCurrentHP || 0) : (member ? member.curHP : 0);
    const maxHp = isActive ? (state.p2MonMaxHP || 1) : (member ? member.maxHP : 1);
    const status = isActive ? (state.p2StatusCond || 'NONE') : (member ? (member.status || 'NONE') : 'NONE');
    const species = isActive ? state.p2MonSpecies : (member ? member.species : 0);
    const pct = maxHp > 0 ? Math.max(0, Math.min(100, (hp / maxHp) * 100)) : 0;
    const st = formatStatus(status);

    const row = document.createElement('div');
    row.className = `target-row ${valid ? '' : 'invalid'}`;

    const img = document.createElement('img');
    img.className = 'target-row-sprite';
    img.alt = '';
    setSprite(img, species, false);

    const infoEl = document.createElement('div');
    infoEl.className = 'target-row-info';

    const nameEl = document.createElement('span');
    nameEl.className = 'target-row-name';
    nameEl.textContent = isActive ? 'ACTIVE' : getSpeciesName(species, nameEl);

    const metaEl = document.createElement('span');
    metaEl.className = 'target-row-meta';
    metaEl.textContent = `${isActive ? 'In battle' : 'Party slot ' + (slotIdx + 1)}` +
        (st.text ? ` · ${st.text}` : '');

    const barWrap = document.createElement('div');
    barWrap.className = 'mini-hp-bar-container';
    const barFill = document.createElement('div');
    barFill.className = 'mini-hp-bar-fill';
    barFill.style.width = pct + '%';
    barFill.style.backgroundColor = hpColor(pct);
    barWrap.appendChild(barFill);

    infoEl.appendChild(nameEl);
    infoEl.appendChild(metaEl);
    infoEl.appendChild(barWrap);

    const useEl = document.createElement('span');
    useEl.className = 'target-row-use';
    useEl.textContent = valid ? 'USE' : 'Cannot';

    row.appendChild(img);
    row.appendChild(infoEl);
    row.appendChild(useEl);

    if (valid) {
        row.addEventListener('click', () => {
            // The active mon is targeted with 0xFF (bench slots 0-5);
            // the C bridge additionally treats a bench slot that IS the
            // active battler's slot as active, so HP/status always land on
            // the real battle copy.
            sendAction(2, pendingItemSlot, { targetPartyIndex: isActive ? 0xFF : slotIdx, itemId: pendingItemId });
        });
    }
    return row;
}

function showTargetSelect(itemSlot, itemId) {
    const state = currentBattleState;
    if (!state || !state.partyData) return;
    pendingItemSlot = itemSlot;
    pendingItemId = itemId;
    targetModalTitle.textContent = 'Use item on...';
    targetModalItem.textContent = getItemName(itemId, targetModalItem);
    targetSelectList.innerHTML = '';

    const cls = itemClass(itemId);
    const activeSlot = state.p2MonIndex;

    // Active mon first
    const activeValid = targetValidForClass(cls, {
        hp: state.p2MonCurrentHP, maxHp: state.p2MonMaxHP, status: state.p2StatusCond
    });
    targetSelectList.appendChild(buildTargetRow(activeSlot, null, true, activeValid));

    // Bench members
    state.partyData.forEach((member, i) => {
        if (!member || !member.species || i === activeSlot) return;
        const valid = targetValidForClass(cls, { hp: member.curHP, maxHp: member.maxHP, status: member.status });
        targetSelectList.appendChild(buildTargetRow(i, member, false, valid));
    });

    targetSelectModal.classList.remove('hidden');
}

// Double battle move targeting: pick which P1 battler the move hits. The C
// bridge exports p1BattlerId (the one facing the waiting P2 mon) and
// p1BattlerId2 with their full blocks; only living targets are offered.
function showMoveTargetChooser(moveSlot) {
    const state = currentBattleState;
    if (!state || !state.isDoubleBattle) {
        sendAction(0, moveSlot);
        return;
    }

    const targets = [];
    if (state.p1BattlerId !== undefined && state.p1BattlerId !== 0xFF) {
        targets.push({
            id: state.p1BattlerId,
            hp: state.p1MonCurrentHP || 0,
            maxHp: state.p1MonMaxHP || 1,
            status: state.p1StatusCond,
            species: state.p1MonSpecies,
            label: state.p1BattlerId === 0 ? 'P1 LEFT' : 'P1 RIGHT'
        });
    }
    if (state.p1BattlerId2 !== undefined && state.p1BattlerId2 !== 0xFF) {
        targets.push({
            id: state.p1BattlerId2,
            hp: state.p1MonCurrentHP2 || 0,
            maxHp: state.p1MonMaxHP2 || 1,
            status: state.p1StatusCond2,
            species: state.p1MonSpecies2,
            label: state.p1BattlerId2 === 0 ? 'P1 LEFT' : 'P1 RIGHT'
        });
    }
    const alive = targets.filter(t => t.hp > 0);

    if (alive.length === 1) {
        // Only one living target: send straight away.
        sendAction(0, moveSlot, { moveTarget: alive[0].id });
        return;
    }
    if (alive.length === 0) {
        sendAction(0, moveSlot);
        return;
    }

    moveTargetTitle.textContent = 'Choose target';
    moveTargetList.innerHTML = '';
    for (const t of targets) {
        const row = document.createElement('div');
        row.className = `target-row ${t.hp > 0 ? '' : 'invalid'}`;

        const img = document.createElement('img');
        img.className = 'target-row-sprite';
        img.alt = '';
        setSprite(img, t.species, false);

        const infoEl = document.createElement('div');
        infoEl.className = 'target-row-info';

        const nameEl = document.createElement('span');
        nameEl.className = 'target-row-name';
        nameEl.textContent = getSpeciesName(t.species, nameEl);

        const metaEl = document.createElement('span');
        metaEl.className = 'target-row-meta';
        const st = formatStatus(t.status);
        metaEl.textContent = t.label + (st.text ? ` · ${st.text}` : '');

        const pct = t.maxHp > 0 ? Math.max(0, Math.min(100, (t.hp / t.maxHp) * 100)) : 0;
        const barWrap = document.createElement('div');
        barWrap.className = 'mini-hp-bar-container';
        const barFill = document.createElement('div');
        barFill.className = 'mini-hp-bar-fill';
        barFill.style.width = pct + '%';
        barFill.style.backgroundColor = hpColor(pct);
        barWrap.appendChild(barFill);

        infoEl.appendChild(nameEl);
        infoEl.appendChild(metaEl);
        infoEl.appendChild(barWrap);

        const useEl = document.createElement('span');
        useEl.className = 'target-row-use';
        useEl.textContent = t.hp > 0 ? 'TARGET' : 'Fainted';

        row.appendChild(img);
        row.appendChild(infoEl);
        row.appendChild(useEl);

        if (t.hp > 0) {
            row.addEventListener('click', () => {
                moveTargetModal.classList.add('hidden');
                sendAction(0, moveSlot, { moveTarget: t.id });
            });
        }
        moveTargetList.appendChild(row);
    }
    moveTargetModal.classList.remove('hidden');
}

function showPokemonInfo(slotIdx) {
    const state = currentBattleState;
    const member = state.partyData && state.partyData[slotIdx];
    if (!member || !member.species) return;

    const st = formatStatus(member.status);
    const pct = member.maxHP > 0 ? Math.max(0, Math.min(100, (member.curHP / member.maxHP) * 100)) : 0;

    const statsLabels = ['HP', 'Atk', 'Def', 'SpA', 'SpD', 'Spe'];
    const statsValues = [member.stats[0], member.stats[1], member.stats[2], member.stats[4], member.stats[5], member.stats[3]];

    const moves = [];
    for (let i = 0; i < 4; i++) {
        if (!member.moves[i]) continue;
        if (member.moves[i] > 354) {
            console.warn(`Skipping out-of-range move id ${member.moves[i]} (slot ${slotIdx + 1}, move ${i + 1}) - stale mgba_bridge.lua offsets?`);
            continue;
        }
        const typeName = getTypeName(member.types[i]);
        moves.push({
            id: member.moves[i],
            typeName: typeName || '',
            typeColor: (typeName && TYPE_COLORS[typeName]) || '#94a3b8',
            pp: member.pp[i],
            ppMax: member.ppMax[i],
            power: member.powers[i] || 0,
            accuracy: member.accuracy[i] || 0
        });
    }

    const body = pokemonInfoBody;
    body.innerHTML = '';
    body.classList.add('info-modal-body');

    const head = document.createElement('div');
    head.className = 'info-modal-head';
    const nameEl = document.createElement('span');
    nameEl.className = 'info-modal-name';
    nameEl.textContent = getSpeciesName(member.species, nameEl);
    const metaEl = document.createElement('span');
    metaEl.className = 'info-modal-meta';
    metaEl.textContent = `Slot ${slotIdx + 1} · Lv ${member.level}${genderText(member.gender)}`;
    head.appendChild(nameEl);
    head.appendChild(metaEl);

    const hpBarWrap = document.createElement('div');
    hpBarWrap.className = 'hp-wrap';
    const hpBar = document.createElement('div');
    hpBar.className = 'hp-bar';
    const hpFill = document.createElement('div');
    hpFill.className = 'hp-fill';
    hpFill.style.width = pct + '%';
    hpFill.style.backgroundColor = hpColor(pct);
    hpBar.appendChild(hpFill);
    hpBarWrap.appendChild(hpBar);
    const hpNum = document.createElement('span');
    hpNum.className = 'hp-num';
    hpNum.textContent = `${member.curHP} / ${member.maxHP}`;
    hpBarWrap.appendChild(hpNum);

    const statsGrid = document.createElement('div');
    statsGrid.className = 'info-modal-stats';
    for (let i = 0; i < 6; i++) {
        const cell = document.createElement('div');
        cell.className = 'info-stat';
        const label = document.createElement('span');
        label.textContent = statsLabels[i];
        const value = document.createElement('span');
        value.className = 'info-stat-value';
        value.textContent = statsValues[i];
        cell.appendChild(label);
        cell.appendChild(value);
        statsGrid.appendChild(cell);
    }

    const movesHead = document.createElement('div');
    movesHead.className = 'info-moves-head';
    movesHead.textContent = moves.length ? 'MOVESET' : 'NO MOVES';

    body.appendChild(head);
    body.appendChild(hpBarWrap);
    body.appendChild(statsGrid);
    body.appendChild(movesHead);

    if (moves.length) {
        const movesTable = document.createElement('table');
        movesTable.className = 'info-moves-table';
        for (const mv of moves) {
            const row = document.createElement('tr');
            const nameTd = document.createElement('td');
            const moveNameEl = document.createElement('span');
            moveNameEl.textContent = getMoveName(mv.id, moveNameEl);
            nameTd.appendChild(moveNameEl);
            const typeTd = document.createElement('td');
            const typeTag = document.createElement('span');
            typeTag.className = 'info-move-type';
            typeTag.style.background = mv.typeColor;
            typeTag.textContent = mv.typeName || '???';
            typeTd.appendChild(typeTag);
            const ppTd = document.createElement('td');
            ppTd.textContent = `PP ${mv.pp}/${mv.ppMax}`;
            const powTd = document.createElement('td');
            powTd.textContent = mv.power > 0 ? `Pow ${mv.power}` : 'Pow —';
            const accTd = document.createElement('td');
            accTd.textContent = mv.accuracy > 0 ? `Acc ${mv.accuracy}` : 'Acc —';

            row.appendChild(nameTd);
            row.appendChild(typeTd);
            row.appendChild(ppTd);
            row.appendChild(powTd);
            row.appendChild(accTd);
            movesTable.appendChild(row);
        }
        body.appendChild(movesTable);
    }

    pokemonInfoModal.classList.remove('hidden');
}

/* ---------- Move tooltips ---------- */

let moveDescCache = {};

// Gen 3 flavor text for a move id (prefer the emerald version group).
function getMoveDescription(moveId, cb) {
    if (moveDescCache[moveId]) {
        if (moveDescCache[moveId] === '') cb(null);
        else cb(moveDescCache[moveId]);
        return;
    }
    fetch(`https://pokeapi.co/api/v2/move/${moveId}/`)
        .then(r => r.ok ? r.json() : null)
        .then(data => {
            let text = null;
            if (data && data.flavor_text_entries) {
                const en = data.flavor_text_entries.filter(e => e.language.name === 'en');
                const pick = en.find(e => e.version_group.name === 'emerald')
                          || en.find(e => e.version_group.name === 'ruby-sapphire')
                          || en.find(e => e.version_group.name === 'firered-leafgreen')
                          || en[0];
                if (pick) text = pick.flavor_text.replace(/[\f\n\r]/g, ' ').replace(/\s+/g, ' ').trim();
            }
            moveDescCache[moveId] = text || '';
            cb(text);
        })
        .catch(() => { moveDescCache[moveId] = ''; cb(null); });
}

// Gen 3 has no per-move category: power-0 moves are status, everything else
// splits physical/special by type (pre-Gen 4 rule: Fire..Dark -> special).
function moveCategory(power, typeName) {
    if (!power || power === 0) return { text: 'Status', cls: 'cat-status' };
    const physical = new Set(['normal', 'fighting', 'flying', 'ground', 'rock', 'bug', 'ghost', 'poison', 'steel']);
    if (physical.has(typeName)) return { text: 'Physical', cls: 'cat-physical' };
    return { text: 'Special', cls: 'cat-special' };
}

function showMoveTooltip(btn, moveSlot) {
    const state = currentBattleState;
    if (!state || !state.partyData) return;
    const member = state.partyData[state.p2MonIndex];
    if (!member || !member.moves[moveSlot]) return;

    const moveId = member.moves[moveSlot];
    const power = member.powers[moveSlot];
    const accuracy = member.accuracy[moveSlot];
    const typeName = getTypeName(member.types[moveSlot]);
    const cat = moveCategory(power, typeName);

    moveTooltip.innerHTML = '';
    const nameEl = document.createElement('div');
    nameEl.className = 'tt-name';
    nameEl.textContent = getMoveName(moveId, nameEl);
    moveTooltip.appendChild(nameEl);

    const tagRow = document.createElement('div');
    tagRow.className = 'tt-tags';
    const typeTag = document.createElement('span');
    typeTag.className = 'tt-tag';
    typeTag.style.background = (typeName && TYPE_COLORS[typeName]) || '#94a3b8';
    typeTag.textContent = typeName ? typeName.toUpperCase() : '???';
    const catTag = document.createElement('span');
    catTag.className = `tt-tag ${cat.cls}`;
    catTag.textContent = cat.text.toUpperCase();
    tagRow.appendChild(typeTag);
    tagRow.appendChild(catTag);
    moveTooltip.appendChild(tagRow);

    const statsEl = document.createElement('div');
    statsEl.className = 'tt-stats';
    statsEl.appendChild(statCell('Power', power > 0 ? String(power) : '—'));
    statsEl.appendChild(statCell('Accuracy', accuracy > 0 ? accuracy + '%' : '—'));
    statsEl.appendChild(statCell('PP', `${member.pp[moveSlot]}/${member.ppMax[moveSlot]}`));
    moveTooltip.appendChild(statsEl);

    const descEl = document.createElement('div');
    descEl.className = 'tt-desc';
    descEl.textContent = '...';
    moveTooltip.appendChild(descEl);

    getMoveDescription(moveId, (text) => {
        if (!moveTooltip.classList.contains('hidden') && moveTooltip.dataset.moveId === String(moveId)) {
            descEl.textContent = text || 'No description available.';
        }
    });

    moveTooltip.dataset.moveId = String(moveId);
    moveTooltip.classList.remove('hidden');
}

function statCell(label, value) {
    const cell = document.createElement('div');
    cell.className = 'tt-stat';
    const l = document.createElement('span');
    l.textContent = label;
    const v = document.createElement('span');
    v.className = 'tt-stat-value';
    v.textContent = value;
    cell.appendChild(l);
    cell.appendChild(v);
    return cell;
}

function hideMoveTooltip() {
    moveTooltip.classList.add('hidden');
    delete moveTooltip.dataset.moveId;
}

function positionMoveTooltip(e) {
    if (moveTooltip.classList.contains('hidden')) return;
    const pad = 14;
    let x = e.clientX + pad;
    let y = e.clientY + pad;
    const r = moveTooltip.getBoundingClientRect();
    if (x + r.width > window.innerWidth - 8) x = e.clientX - r.width - pad;
    if (y + r.height > window.innerHeight - 8) y = e.clientY - r.height - pad;
    moveTooltip.style.left = x + 'px';
    moveTooltip.style.top = y + 'px';
}

// Status badges render the explicit status strings from the bridge. Colors
// match the GBA UI via the .status-<code> classes in style.css.
function updateStatusBadge(el, statusStr) {
    if (!el) return;
    const s = String(statusStr || '').toUpperCase();
    if (!s || s === 'NONE' || s === '0') {
        el.classList.add('hidden');
        el.textContent = '';
        return;
    }
    el.classList.remove('hidden');
    el.textContent = s;
    el.className = 'status-badge status-' + s.toLowerCase();
}

// Hard reset of all slot-2 elements (cards, bases, sprites). Called on a
// new battle so nothing from a previous (double) battle can linger into
// singles - no stale text, no stray bases/sprites.
function resetSecondSlots() {
    p1bCard.classList.add('hidden');
    p2bCard.classList.add('hidden');
    p1bPlatform.classList.add('hidden');
    p2bPlatform.classList.add('hidden');
    p1bName.textContent = '-';
    p1bLevel.textContent = '-';
    p1bGender.textContent = '';
    p1bHpBar.style.width = '0%';
    p1bSprite.removeAttribute('src');
    p2bName.textContent = '-';
    p2bLevel.textContent = '-';
    p2bGender.textContent = '';
    p2bHpBar.style.width = '0%';
    p2bHpText.textContent = '-/-';
    p2bSprite.removeAttribute('src');
    p1Card.classList.remove('deciding');
    p2Card.classList.remove('deciding');
}

// Second active mon cards and platforms (double battles). The mon1 blocks
// always describe the WAITING battler (whose moves the grid shows), so the
// "2" blocks are the partners on each side. Everything is hard-hidden and
// cleared in singles (see .hidden rule + resetSecondSlots).
function renderSecondCards(state) {
    const inDoubles = !!state.isDoubleBattle;
    // Doubles-only layout: the CSS rule set scoped to .arena.doubles moves
    // every card to the top edge as two stacks, clear of all sprites/bases.
    arenaEl.classList.toggle('doubles', inDoubles);
    const p1Valid = !!(state.p1MonSpecies2 && state.p1MonSpecies2 > 0);
    const p2Valid = !!(state.p2MonSpecies2 && state.p2MonSpecies2 > 0);

    p1bCard.classList.toggle('hidden', !inDoubles || !p1Valid);
    p2bCard.classList.toggle('hidden', !inDoubles || !p2Valid);
    p1bPlatform.classList.toggle('hidden', !inDoubles || !p1Valid);
    p2bPlatform.classList.toggle('hidden', !inDoubles || !p2Valid);

    if (inDoubles && p1Valid) {
        const p1Max = state.p1MonMaxHP2 > 0 ? state.p1MonMaxHP2 : 1;
        const p1Cur = Math.min(state.p1MonCurrentHP2, p1Max);
        const p1Pct = Math.max(0, Math.min(100, (p1Cur / p1Max) * 100));
        p1bName.textContent = getSpeciesName(state.p1MonSpecies2, p1bName);
        p1bLevel.textContent = state.p1Level2 || '-';
        p1bGender.textContent = genderText(state.p1Gender2);
        updateStatusBadge(p1bStatus, state.p1StatusCond2);
        p1bHpBar.style.width = p1Pct + '%';
        p1bHpBar.style.backgroundColor = hpColor(p1Pct);
        setSprite(p1bSprite, state.p1MonSpecies2, false);
    }
    if (inDoubles && p2Valid) {
        const p2Max = state.p2MonMaxHP2 > 0 ? state.p2MonMaxHP2 : 1;
        const p2Cur = Math.min(state.p2MonCurrentHP2, p2Max);
        const p2Pct = Math.max(0, Math.min(100, (p2Cur / p2Max) * 100));
        p2bName.textContent = getSpeciesName(state.p2MonSpecies2, p2bName);
        p2bLevel.textContent = state.p2Level2 || '-';
        p2bGender.textContent = genderText(state.p2Gender2);
        updateStatusBadge(p2bStatus, state.p2StatusCond2);
        p2bHpBar.style.width = p2Pct + '%';
        p2bHpBar.style.backgroundColor = hpColor(p2Pct);
        p2bHpText.textContent = `${p2Cur} / ${p2Max}`;
        setSprite(p2bSprite, state.p2MonSpecies2, true);
    }

    // Glow the deciding card pair in doubles (card 1 = the WAITING battler
    // and the P1 mon facing it).
    p1Card.classList.toggle('deciding', inDoubles);
    p2Card.classList.toggle('deciding', inDoubles);
}

function updateUI(state) {
    // P1 (opponent / main player)
    const p1Max = state.p1MonMaxHP > 0 ? state.p1MonMaxHP : 1;
    const p1Cur = Math.min(state.p1MonCurrentHP, p1Max);
    const p1Pct = Math.max(0, Math.min(100, (p1Cur / p1Max) * 100));
    p1Name.textContent = getSpeciesName(state.p1MonSpecies, p1Name);
    p1Gender.textContent = genderText(state.p1Gender);
    p1Level.textContent = state.p1Level || '-';
    updateStatusBadge(p1Status, state.p1StatusCond);
    p1HpBar.style.width = p1Pct + '%';
    p1HpBar.style.backgroundColor = hpColor(p1Pct);
    setSprite(p1Sprite, state.p1MonSpecies, false);

    // P2 (your active mon)
    const p2Max = state.p2MonMaxHP > 0 ? state.p2MonMaxHP : 1;
    const p2Cur = Math.min(state.p2MonCurrentHP, p2Max);
    const p2Pct = Math.max(0, Math.min(100, (p2Cur / p2Max) * 100));
    p2Name.textContent = getSpeciesName(state.p2MonSpecies, p2Name);
    p2Level.textContent = state.p2Level || '-';
    p2Gender.textContent = genderText(state.p2Gender);
    updateStatusBadge(p2Status, state.p2StatusCond);
    p2HpBar.style.width = p2Pct + '%';
    p2HpBar.style.backgroundColor = hpColor(p2Pct);
    p2HpText.textContent = `${p2Cur} / ${p2Max}`;
    setSprite(p2Sprite, state.p2MonSpecies, true);

    // Move buttons
    const moveButtons = moveGrid.querySelectorAll('.move-btn');
    for (let i = 0; i < 4; i++) {
        const btn = moveButtons[i];
        const moveId = state.p2Moves[i];
        if (moveId && moveId > 0) {
            btn.disabled = false;
            btn.querySelector('.move-name').textContent = getMoveName(moveId, btn.querySelector('.move-name'));
            btn.querySelector('.move-pp').textContent = `PP ${state.p2PP[i]}`;
            moveTypeName(moveId);
        } else {
            btn.disabled = true;
            btn.querySelector('.move-name').textContent = '---';
            btn.querySelector('.move-type').textContent = '';
            btn.querySelector('.move-type').style.background = '';
            btn.querySelector('.move-pp').textContent = 'PP -';
        }
    }
    highlightMoveTypes();

    // Balls tray
    const p2Alive = (state.p2PartyHP || []).filter(h => h > 0).length;
    renderBalls($('p2-balls'), p2Alive, 6);
    renderBalls($('p1-balls'), state.p1PartyAlive || 0, 6);

    // Double battle partner cards
    renderSecondCards(state);

    // Bag contents can change mid-battle (consumed slots) - refresh while open
    if (!bagDrawer.classList.contains('hidden')) {
        renderBag();
    }
}

/* ---------- WebSocket ---------- */
function connectWebSocket() {
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${wsProtocol}//${window.location.hostname}:8080`;
    ws = new WebSocket(url);

    ws.onopen = () => {
        connEl.className = 'conn waiting';
        statusText.textContent = 'WAITING FOR mGBA...';
    };

    ws.onclose = () => {
        connEl.className = 'conn disconnected';
        statusText.textContent = 'DISCONNECTED';
        setTimeout(connectWebSocket, 3000);
    };

    ws.onerror = () => {};

    ws.onmessage = (event) => {
        try {
            const data = JSON.parse(event.data);
            const isReplay = data.replayed === true;

            // Only clear the send watchdog on explicit delivery confirmation:
            // an actionApplied ACK from Lua or a fresh non-replayed state
            // broadcast. NEVER clear it on status(mgbaConnected:false), or a
            // mid-click disconnect will strand the UI on "ACTION SENT".
            if (pendingActionTimer !== null
                && (data.type === 'actionApplied' || (data.type === 'state' && !isReplay))) {
                clearTimeout(pendingActionTimer);
                pendingActionTimer = null;
            }

            if (data.type === 'status') {
                if (data.mgbaConnected) {
                    connEl.className = 'conn connected';
                    statusText.textContent = 'mGBA CONNECTED';
                } else {
                    connEl.className = 'conn waiting';
                    statusText.textContent = 'WAITING FOR mGBA...';
                }
            } else if (data.type === 'actionApplied') {
                // Positive ACK from Lua bridge: RAM write succeeded.
                return;
            } else if (data.type === 'state') {
                connEl.className = 'conn connected';
                statusText.textContent = 'mGBA CONNECTED';

                // Battle lifecycle: clear log & doubles leftovers on battleEnded 1->0 edge
                if (!isReplay && prevBattleState
                    && !data.battleEnded && prevBattleState.battleEnded) {
                    clearLog();
                    lastLoggedTurn = 0;
                    lastSeenSeq = -1;
                    resetSecondSlots();
                }

                // Reset resilience: if the ROM was reset or a save state loaded,
                // msgSequenceId drops below lastSeenSeq; re-sync immediately.
                if (!isReplay
                    && data.msgSequenceId !== undefined
                    && data.msgSequenceId < lastSeenSeq) {
                    lastSeenSeq = -1;
                }

                // RAM event-driven logging on every fresh msgSequenceId change
                if (!isReplay
                    && data.msgSequenceId !== undefined
                    && data.msgSequenceId !== lastSeenSeq
                    && data.lastMessage
                    && data.lastMessage.trim() !== '') {
                    appendTurnLog(data);
                    lastSeenSeq = data.msgSequenceId;
                }

                // Store as previous before overwriting
                prevBattleState = currentBattleState;
                currentBattleState = data;

                updateUI(data);

                // Player 2's turn: unlock controls ONLY while the GBA is
                // waiting for our input (gP2WaitingForInput == 1)
                if (!isReplay && data.waiting) {
                    p2WaitingForInput = true;
                    controlsSection.classList.remove('disabled');
                    turnBanner.className = 'turn-banner active';
                    renderPartyDrawer();
                    renderBag();
                    if (data.forceSwitch) {
                        // Forced switch (active mon fainted/forced out):
                        // only the party picker is available - moves, bag
                        // and forfeit are locked and the drawer opens
                        // automatically.
                        turnBanner.textContent = 'YOUR POKEMON FAINTED - SWITCH!';
                        controlsSection.classList.add('disabled');
                        partyDrawer.classList.remove('hidden');
                    } else {
                        turnBanner.textContent = 'YOUR TURN - SELECT AN ACTION!';
                    }
                } else if (isReplay) {
                    p2WaitingForInput = false;
                    controlsSection.classList.add('disabled');
                    turnBanner.className = 'turn-banner waiting';
                    turnBanner.textContent = 'SYNCING STATE...';
                } else {
                    p2WaitingForInput = false;
                    controlsSection.classList.add('disabled');
                    turnBanner.className = 'turn-banner waiting';
                    turnBanner.textContent = 'Waiting for P1...';
                }
            }
        } catch (e) {
            console.error('[P2 Web] Parse error:', e);
        }
    };
}

/* ---------- Actions ---------- */
function sendAction(actionType, actionIndex, extra) {
    // Double-click lock: only ONE action per gP2WaitingForInput window.
    if (!p2WaitingForInput) return;

    // Check socket health BEFORE locking controls so offline clicks never strand the UI.
    if (!ws || ws.readyState !== WebSocket.OPEN) {
        turnBanner.className = 'turn-banner active';
        turnBanner.textContent = 'NOT CONNECTED TO BRIDGE SERVER - RETRY WHEN ONLINE';
        return;
    }

    const wasForceSwitch = Boolean(currentBattleState && currentBattleState.forceSwitch);
    p2WaitingForInput = false;
    controlsSection.classList.add('disabled');

    const payload = { actionType, actionIndex, target: 0xFF };
    if (extra) {
        if (extra.targetPartyIndex !== undefined) payload.targetPartyIndex = extra.targetPartyIndex;
        if (extra.itemId !== undefined) payload.itemId = extra.itemId;
        if (extra.moveTarget !== undefined) payload.moveTarget = extra.moveTarget;
    }
    ws.send(JSON.stringify(payload));

    turnBanner.className = 'turn-banner sent';
    turnBanner.textContent = 'ACTION SENT - WAITING FOR P1...';
    partyDrawer.classList.add('hidden');

    // Send watchdog: re-arms the exact right control mode (normal turn vs forced switch)
    // if neither actionApplied ACK nor fresh state arrives within 2.5s.
    if (pendingActionTimer !== null) clearTimeout(pendingActionTimer);
    pendingActionTimer = setTimeout(() => {
        pendingActionTimer = null;
        p2WaitingForInput = true;
        turnBanner.className = 'turn-banner active';
        if (wasForceSwitch) {
            controlsSection.classList.add('disabled');
            partyDrawer.classList.remove('hidden');
            turnBanner.textContent = 'SWITCH NOT RECEIVED - PICK A POKEMON AGAIN';
        } else {
            controlsSection.classList.remove('disabled');
            turnBanner.textContent = 'ACTION NOT RECEIVED - CLICK AGAIN';
        }
        console.warn('[P2 Web] No confirmation for the sent action within 2.5s - re-armed.');
    }, 2500);
    bagDrawer.classList.add('hidden');
    targetSelectModal.classList.add('hidden');
    moveTargetModal.classList.add('hidden');
}

// Full Gen 3 move-name table (move id -> name), generated from pokeemerald's
// include/constants/moves.h + src/data/text/move_names.h (354 moves). Removes the
// dependency on PokeAPI for move names in the party inspection modal and tooltip.
const MOVE_NAMES = {
    1 : "Pound",
    2 : "Karate Chop",
    3 : "Double Slap",
    4 : "Comet Punch",
    5 : "Mega Punch",
    6 : "Pay Day",
    7 : "Fire Punch",
    8 : "Ice Punch",
    9 : "Thunder Punch",
    10 : "Scratch",
    11 : "Vice Grip",
    12 : "Guillotine",
    13 : "Razor Wind",
    14 : "Swords Dance",
    15 : "Cut",
    16 : "Gust",
    17 : "Wing Attack",
    18 : "Whirlwind",
    19 : "Fly",
    20 : "Bind",
    21 : "Slam",
    22 : "Vine Whip",
    23 : "Stomp",
    24 : "Double Kick",
    25 : "Mega Kick",
    26 : "Jump Kick",
    27 : "Rolling Kick",
    28 : "Sand Attack",
    29 : "Headbutt",
    30 : "Horn Attack",
    31 : "Fury Attack",
    32 : "Horn Drill",
    33 : "Tackle",
    34 : "Body Slam",
    35 : "Wrap",
    36 : "Take Down",
    37 : "Thrash",
    38 : "Double Edge",
    39 : "Tail Whip",
    40 : "Poison Sting",
    41 : "Twineedle",
    42 : "Pin Missile",
    43 : "Leer",
    44 : "Bite",
    45 : "Growl",
    46 : "Roar",
    47 : "Sing",
    48 : "Supersonic",
    49 : "Sonic Boom",
    50 : "Disable",
    51 : "Acid",
    52 : "Ember",
    53 : "Flamethrower",
    54 : "Mist",
    55 : "Water Gun",
    56 : "Hydro Pump",
    57 : "Surf",
    58 : "Ice Beam",
    59 : "Blizzard",
    60 : "Psybeam",
    61 : "Bubble Beam",
    62 : "Aurora Beam",
    63 : "Hyper Beam",
    64 : "Peck",
    65 : "Drill Peck",
    66 : "Submission",
    67 : "Low Kick",
    68 : "Counter",
    69 : "Seismic Toss",
    70 : "Strength",
    71 : "Absorb",
    72 : "Mega Drain",
    73 : "Leech Seed",
    74 : "Growth",
    75 : "Razor Leaf",
    76 : "Solar Beam",
    77 : "Poison Powder",
    78 : "Stun Spore",
    79 : "Sleep Powder",
    80 : "Petal Dance",
    81 : "String Shot",
    82 : "Dragon Rage",
    83 : "Fire Spin",
    84 : "Thunder Shock",
    85 : "Thunderbolt",
    86 : "Thunder Wave",
    87 : "Thunder",
    88 : "Rock Throw",
    89 : "Earthquake",
    90 : "Fissure",
    91 : "Dig",
    92 : "Toxic",
    93 : "Confusion",
    94 : "Psychic",
    95 : "Hypnosis",
    96 : "Meditate",
    97 : "Agility",
    98 : "Quick Attack",
    99 : "Rage",
    100 : "Teleport",
    101 : "Night Shade",
    102 : "Mimic",
    103 : "Screech",
    104 : "Double Team",
    105 : "Recover",
    106 : "Harden",
    107 : "Minimize",
    108 : "Smokescreen",
    109 : "Confuse Ray",
    110 : "Withdraw",
    111 : "Defense Curl",
    112 : "Barrier",
    113 : "Light Screen",
    114 : "Haze",
    115 : "Reflect",
    116 : "Focus Energy",
    117 : "Bide",
    118 : "Metronome",
    119 : "Mirror Move",
    120 : "Self Destruct",
    121 : "Egg Bomb",
    122 : "Lick",
    123 : "Smog",
    124 : "Sludge",
    125 : "Bone Club",
    126 : "Fire Blast",
    127 : "Waterfall",
    128 : "Clamp",
    129 : "Swift",
    130 : "Skull Bash",
    131 : "Spike Cannon",
    132 : "Constrict",
    133 : "Amnesia",
    134 : "Kinesis",
    135 : "Soft Boiled",
    136 : "Hi Jump Kick",
    137 : "Glare",
    138 : "Dream Eater",
    139 : "Poison Gas",
    140 : "Barrage",
    141 : "Leech Life",
    142 : "Lovely Kiss",
    143 : "Sky Attack",
    144 : "Transform",
    145 : "Bubble",
    146 : "Dizzy Punch",
    147 : "Spore",
    148 : "Flash",
    149 : "Psywave",
    150 : "Splash",
    151 : "Acid Armor",
    152 : "Crabhammer",
    153 : "Explosion",
    154 : "Fury Swipes",
    155 : "Bonemerang",
    156 : "Rest",
    157 : "Rock Slide",
    158 : "Hyper Fang",
    159 : "Sharpen",
    160 : "Conversion",
    161 : "Tri Attack",
    162 : "Super Fang",
    163 : "Slash",
    164 : "Substitute",
    165 : "Struggle",
    166 : "Sketch",
    167 : "Triple Kick",
    168 : "Thief",
    169 : "Spider Web",
    170 : "Mind Reader",
    171 : "Nightmare",
    172 : "Flame Wheel",
    173 : "Snore",
    174 : "Curse",
    175 : "Flail",
    176 : "Conversion 2",
    177 : "Aeroblast",
    178 : "Cotton Spore",
    179 : "Reversal",
    180 : "Spite",
    181 : "Powder Snow",
    182 : "Protect",
    183 : "Mach Punch",
    184 : "Scary Face",
    185 : "Faint Attack",
    186 : "Sweet Kiss",
    187 : "Belly Drum",
    188 : "Sludge Bomb",
    189 : "Mud Slap",
    190 : "Octazooka",
    191 : "Spikes",
    192 : "Zap Cannon",
    193 : "Foresight",
    194 : "Destiny Bond",
    195 : "Perish Song",
    196 : "Icy Wind",
    197 : "Detect",
    198 : "Bone Rush",
    199 : "Lock On",
    200 : "Outrage",
    201 : "Sandstorm",
    202 : "Giga Drain",
    203 : "Endure",
    204 : "Charm",
    205 : "Rollout",
    206 : "False Swipe",
    207 : "Swagger",
    208 : "Milk Drink",
    209 : "Spark",
    210 : "Fury Cutter",
    211 : "Steel Wing",
    212 : "Mean Look",
    213 : "Attract",
    214 : "Sleep Talk",
    215 : "Heal Bell",
    216 : "Return",
    217 : "Present",
    218 : "Frustration",
    219 : "Safeguard",
    220 : "Pain Split",
    221 : "Sacred Fire",
    222 : "Magnitude",
    223 : "Dynamic Punch",
    224 : "Megahorn",
    225 : "Dragon Breath",
    226 : "Baton Pass",
    227 : "Encore",
    228 : "Pursuit",
    229 : "Rapid Spin",
    230 : "Sweet Scent",
    231 : "Iron Tail",
    232 : "Metal Claw",
    233 : "Vital Throw",
    234 : "Morning Sun",
    235 : "Synthesis",
    236 : "Moonlight",
    237 : "Hidden Power",
    238 : "Cross Chop",
    239 : "Twister",
    240 : "Rain Dance",
    241 : "Sunny Day",
    242 : "Crunch",
    243 : "Mirror Coat",
    244 : "Psych Up",
    245 : "Extreme Speed",
    246 : "Ancient Power",
    247 : "Shadow Ball",
    248 : "Future Sight",
    249 : "Rock Smash",
    250 : "Whirlpool",
    251 : "Beat Up",
    252 : "Fake Out",
    253 : "Uproar",
    254 : "Stockpile",
    255 : "Spit Up",
    256 : "Swallow",
    257 : "Heat Wave",
    258 : "Hail",
    259 : "Torment",
    260 : "Flatter",
    261 : "Will-O-Wisp",
    262 : "Memento",
    263 : "Facade",
    264 : "Focus Punch",
    265 : "Smelling Salt",
    266 : "Follow Me",
    267 : "Nature Power",
    268 : "Charge",
    269 : "Taunt",
    270 : "Helping Hand",
    271 : "Trick",
    272 : "Role Play",
    273 : "Wish",
    274 : "Assist",
    275 : "Ingrain",
    276 : "Superpower",
    277 : "Magic Coat",
    278 : "Recycle",
    279 : "Revenge",
    280 : "Brick Break",
    281 : "Yawn",
    282 : "Knock Off",
    283 : "Endeavor",
    284 : "Eruption",
    285 : "Skill Swap",
    286 : "Imprison",
    287 : "Refresh",
    288 : "Grudge",
    289 : "Snatch",
    290 : "Secret Power",
    291 : "Dive",
    292 : "Arm Thrust",
    293 : "Camouflage",
    294 : "Tail Glow",
    295 : "Luster Purge",
    296 : "Mist Ball",
    297 : "Feather Dance",
    298 : "Teeter Dance",
    299 : "Blaze Kick",
    300 : "Mud Sport",
    301 : "Ice Ball",
    302 : "Needle Arm",
    303 : "Slack Off",
    304 : "Hyper Voice",
    305 : "Poison Fang",
    306 : "Crush Claw",
    307 : "Blast Burn",
    308 : "Hydro Cannon",
    309 : "Meteor Mash",
    310 : "Astonish",
    311 : "Weather Ball",
    312 : "Aromatherapy",
    313 : "Fake Tears",
    314 : "Air Cutter",
    315 : "Overheat",
    316 : "Odor Sleuth",
    317 : "Rock Tomb",
    318 : "Silver Wind",
    319 : "Metal Sound",
    320 : "Grass Whistle",
    321 : "Tickle",
    322 : "Cosmic Power",
    323 : "Water Spout",
    324 : "Signal Beam",
    325 : "Shadow Punch",
    326 : "Extrasensory",
    327 : "Sky Uppercut",
    328 : "Sand Tomb",
    329 : "Sheer Cold",
    330 : "Muddy Water",
    331 : "Bullet Seed",
    332 : "Aerial Ace",
    333 : "Icicle Spear",
    334 : "Iron Defense",
    335 : "Block",
    336 : "Howl",
    337 : "Dragon Claw",
    338 : "Frenzy Plant",
    339 : "Bulk Up",
    340 : "Bounce",
    341 : "Mud Shot",
    342 : "Poison Tail",
    343 : "Covet",
    344 : "Volt Tackle",
    345 : "Magical Leaf",
    346 : "Water Sport",
    347 : "Calm Mind",
    348 : "Leaf Blade",
    349 : "Dragon Dance",
    350 : "Rock Blast",
    351 : "Shock Wave",
    352 : "Water Pulse",
    353 : "Doom Desire",
    354 : "Psycho Boost",};

/* ---------- Double-battle log: explicit move targets ---------- */

// Move target classification, generated from include/constants/moves.h ids +
// src/data/battle_moves.h .target values (raw Gen 3 move ids). The ROM never
// prints who a move hit, so the doubles log appends "on TARGET!" using these.
// Self-targeted moves (Harden, Protect, ...) keep the plain "used MOVE!" form.
const SELF_MOVE_IDS = new Set([14, 54, 74, 96, 97, 100, 104, 105, 106, 107, 110, 111, 112, 113, 114, 115, 116, 117, 133, 135, 150, 151, 156, 159, 160, 164, 176, 182, 187, 194, 195, 197, 201, 203, 208, 215, 219, 226, 234, 235, 236, 240, 241, 254, 256, 258, 266, 268, 270, 273, 275, 278, 286, 287, 288, 293, 294, 300, 303, 312, 322, 334, 336, 339, 346, 347, 349]);
// Spread moves that hit BOTH opponents in doubles (Surf, Growl, Tail Whip, ...).
const SPREAD_MOVE_IDS = new Set([13, 39, 43, 45, 51, 57, 59, 75, 81, 129, 145, 157, 181, 196, 230, 239, 257, 284, 304, 314, 323, 330]);
// Moves that hit everyone adjacent (Earthquake, Explosion, Magnitude, ...).
const FIELD_ALL_MOVE_IDS = new Set([89, 120, 153, 222, 298]);
// Hazard setters aimed at the opponents' side of the field (Spikes).
const FIELD_OPP_MOVE_IDS = new Set([191]);
// Moves whose target depends on context (Counter, Mirror Coat, ...): no suffix.
const SKIP_TARGET_MOVE_IDS = new Set([37, 68, 80, 118, 119, 200, 214, 243, 253, 267, 274, 277, 289]);

// Name -> id lookup built once from the embedded move-name table above.
const REVERSE_MOVE_NAMES = (() => {
    const rev = {};
    for (const id in MOVE_NAMES) rev[MOVE_NAMES[id].toUpperCase()] = Number(id);
    return rev;
})();

// Double battles only: append an explicit target to "X used MOVE!" lines so
// the log shows which of the four active Pokemon was hit. Single-target moves
// resolve to the DIRECTLY OPPOSING battler (left faces left, right faces
// right - the engine's default target in doubles); spread/field/self moves
// get their scope suffix or none. Singles are left untouched (the target is
// always the one opponent, so appending it would be redundant).
function annotateMoveTarget(gameText, rawText, state) {
    if (!state.isDoubleBattle) return gameText;
    const m = /^(The opposing |Foe )?([A-Z][A-Z0-9' -]*?) used ([A-Z][A-Z' -]*?)!$/.exec(rawText.trim());
    if (!m) return gameText;
    const hasFoePrefix = Boolean(m[1]);
    const userName = m[2].toUpperCase();
    const moveId = REVERSE_MOVE_NAMES[m[3].toUpperCase()];
    if (!moveId) return gameText;

    if (SELF_MOVE_IDS.has(moveId) || SKIP_TARGET_MOVE_IDS.has(moveId)) return gameText;
    const base = gameText.endsWith('!') ? gameText.slice(0, -1) : gameText;
    if (SPREAD_MOVE_IDS.has(moveId)) return `${base} on all opponents!`;
    if (FIELD_ALL_MOVE_IDS.has(moveId)) return `${base} on the whole field!`;
    if (FIELD_OPP_MOVE_IDS.has(moveId)) return `${base} on the opponents' field!`;

    // Resolve P1/P2 battler IDs -> species names on screen
    const waitBattler = state.p1BattlerId === 0 ? 3 : 1;
    const p2Partner = waitBattler === 3 ? 1 : 3;
    const p1Partner = state.p1BattlerId === 0 ? 2 : 0;

    function speciesForBattler(bId) {
        if (bId === 0 || bId === 2) {
            return bId === state.p1BattlerId ? state.p1MonSpecies : state.p1MonSpecies2;
        }
        return bId === waitBattler ? state.p2MonSpecies : state.p2MonSpecies2;
    }

    // 1. Prefer ROM-exported real target (handles cross-targets, ally hits & mirror matches)
    let targetBattler = null;
    if (state.lastMoveTarget !== undefined && state.lastMoveTarget !== null && state.lastMoveTarget <= 3) {
        targetBattler = state.lastMoveTarget;
    } else {
        // 2. Fallback when connected to an older ROM without lastMoveTarget export:
        //    use the "Foe " prefix (in GBA text, Foe = P2 side, no prefix = P1 side)
        //    so mirror matches never misattribute P1 moves to P2.
        const p2Name = (state.p2MonSpecies ? speciesName(state.p2MonSpecies) : '').toUpperCase();
        const p2Name2 = (state.p2MonSpecies2 ? speciesName(state.p2MonSpecies2) : '').toUpperCase();
        const p1Name = (state.p1MonSpecies ? speciesName(state.p1MonSpecies) : '').toUpperCase();
        const p1Name2 = (state.p1MonSpecies2 ? speciesName(state.p1MonSpecies2) : '').toUpperCase();

        let userBattler = null;
        if (hasFoePrefix) {
            if (p2Name && userName === p2Name) userBattler = waitBattler;
            else if (p2Name2 && userName === p2Name2) userBattler = p2Partner;
        } else {
            if (p1Name && userName === p1Name) userBattler = state.p1BattlerId;
            else if (p1Name2 && userName === p1Name2) userBattler = p1Partner;
        }
        if (userBattler === null) return gameText;
        targetBattler = { 0: 3, 2: 1, 1: 2, 3: 0 }[userBattler];
    }

    const targetSpecies = speciesForBattler(targetBattler);
    const targetName = speciesName(targetSpecies);
    if (!targetName) return gameText;
    const povTarget = (targetBattler === 0 || targetBattler === 2) ? `The opposing ${targetName}` : targetName;
    return `${base} on ${povTarget}!`;
}

function getMoveName(moveId, el) {
    if (!moveId || moveId === 0) return "---";
    const known = MOVE_NAMES[moveId];
    if (known) return known;
    if (el) {
        fetch(`https://pokeapi.co/api/v2/move/${moveId}/`)
            .then(r => r.ok ? r.json() : null)
            .then(data => {
                if (data && data.names) {
                    const en = data.names.find(n => n.language.name === 'en');
                    if (en && el.textContent.startsWith('Move #')) el.textContent = capName(en.name);
                }
            })
            .catch(() => {});
    }
    return `Move #${moveId}`;
}

const ITEM_NAMES = {
    13: "Potion", 19: "Full Restore", 20: "Max Potion", 21: "Hyper Potion",
    22: "Super Potion", 23: "Full Heal", 24: "Revive"
};

// Gen 3 item classification used to decide which items open the target
// selector and which party members it can validly target (mirrors the
// C-side bench-validation on the bridge).
const ITEM_CLASS = {
    heal: new Set([13, 20, 21, 22, 46, 47]),                 // Potion..Hyper Potion, EnergyPowder, Energy Root
    cure: new Set([18, 23, 26, 27, 28, 29, 54]),             // Antidote, Full Heal, Paralyze/Awaken/Burn/Ice Heal, Lava Cookie
    revive: new Set([24, 25, 49]),                           // Revive, Max Revive, Revival Herb
    fullRestore: new Set([19]),                              // Full Restore
    pp: new Set([50, 51, 52, 53])                            // Ether, Max Ether, Elixir, Max Elixir
};

function itemClass(itemId) {
    for (const key of Object.keys(ITEM_CLASS)) {
        if (ITEM_CLASS[key].has(itemId)) return key;
    }
    return null;
}

function itemIsTargetable(itemId) {
    return itemClass(itemId) !== null;
}

let pendingItemSlot = -1;
let pendingItemId = 0;

function getItemName(itemId, el) {
    if (!itemId || itemId === 0) return "???";
    const known = ITEM_NAMES[itemId];
    if (known) return known;
    if (el) {
        fetch(`https://pokeapi.co/api/v2/item/${itemId}/`)
            .then(r => r.ok ? r.json() : null)
            .then(data => {
                if (data && data.names) {
                    const en = data.names.find(n => n.language.name === 'en');
                    if (en && el.textContent.startsWith('Item #')) el.textContent = capName(en.name);
                }
            })
            .catch(() => {});
    }
    return `Item #${itemId}`;
}

/* ---------- Events ---------- */
moveGrid.querySelectorAll('.move-btn').forEach((btn, index) => {
    // In double battles a move click opens the target chooser (the C bridge
    // prompts the two P2 battlers sequentially, so the grid always shows the
    // WAITING mon's moves); in singles the move fires directly.
    btn.addEventListener('click', () => showMoveTargetChooser(index));
    btn.addEventListener('mouseenter', () => showMoveTooltip(btn, index));
    btn.addEventListener('mouseleave', hideMoveTooltip);
    btn.addEventListener('mousemove', positionMoveTooltip);
});

partyToggle.addEventListener('click', () => {
    if (!currentBattleState || !p2WaitingForInput) return;
    if (partyDrawer.classList.contains('hidden')) {
        renderPartyDrawer();
        partyDrawer.classList.remove('hidden');
    } else {
        partyDrawer.classList.add('hidden');
    }
});

bagToggle.addEventListener('click', () => {
    if (!currentBattleState || !p2WaitingForInput) return;
    if (bagDrawer.classList.contains('hidden')) {
        renderBag();
        bagDrawer.classList.remove('hidden');
    } else {
        bagDrawer.classList.add('hidden');
    }
});

forfeitBtn.addEventListener('click', () => {
    if (!currentBattleState || !p2WaitingForInput) return;
    forfeitModal.classList.remove('hidden');
});

btnCancelForfeit.addEventListener('click', () => {
    forfeitModal.classList.add('hidden');
});

btnConfirmForfeit.addEventListener('click', () => {
    forfeitModal.classList.add('hidden');
    sendAction(3, 0);
});

forfeitModal.addEventListener('click', (e) => {
    if (e.target === forfeitModal) forfeitModal.classList.add('hidden');
});

btnCancelTarget.addEventListener('click', () => {
    targetSelectModal.classList.add('hidden');
});

targetSelectModal.addEventListener('click', (e) => {
    if (e.target === targetSelectModal) targetSelectModal.classList.add('hidden');
});

btnCancelMoveTarget.addEventListener('click', () => {
    moveTargetModal.classList.add('hidden');
});

moveTargetModal.addEventListener('click', (e) => {
    if (e.target === moveTargetModal) moveTargetModal.classList.add('hidden');
});

btnClosePokemonInfo.addEventListener('click', () => {
    pokemonInfoModal.classList.add('hidden');
});

pokemonInfoModal.addEventListener('click', (e) => {
    if (e.target === pokemonInfoModal) pokemonInfoModal.classList.add('hidden');
});

connectWebSocket();