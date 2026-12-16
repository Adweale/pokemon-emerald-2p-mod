export interface PartyMemberState {
  species: number;
  level: number;
  gender: number; // 0 = M, 0xFE = F, 0xFF = genderless
  curHP: number;
  maxHP: number;
  status: string; // "NONE" | "PSN" | "BRN" | "PAR" | "SLP" | "FRZ"
  stats: [number, number, number, number, number, number]; // [HP, Atk, Def, Spe, SpA, SpD]
  moves: [number, number, number, number];
  pp: [number, number, number, number];
  ppMax: [number, number, number, number];
  types: [number, number, number, number];
  powers: [number, number, number, number];
  accuracy: [number, number, number, number];
}

export interface BattleStatePayload {
  type: 'state';
  replayed?: boolean;
  waiting: number;
  msgSequenceId: number;
  battleEnded: number;
  isDoubleBattle: number;
  forceSwitch: number;
  p2MonIndex: number;
  p2MonIndex2: number;
  p2StatusCond: string;
  p2StatusCond2: string;
  p2MonSpecies: number;
  p2MonSpecies2: number;
  p2MonCurrentHP: number;
  p2MonMaxHP: number;
  p2MonCurrentHP2: number;
  p2MonMaxHP2: number;
  p2Moves: [number, number, number, number];
  p2Moves2: [number, number, number, number];
  p2PP: [number, number, number, number];
  p2PP2: [number, number, number, number];
  p2PartySpecies: number[];
  p2PartyMaxHP: number[];
  p2PartyHP: number[];
  p1MonSpecies: number;
  p1MonSpecies2: number;
  p1StatusCond: string;
  p1StatusCond2: string;
  p1MonCurrentHP: number;
  p1MonMaxHP: number;
  p1MonCurrentHP2: number;
  p1MonMaxHP2: number;
  p1PartyAlive: number;
  turnCount: number;
  p1Level: number;
  p2Level: number;
  p2Level2: number;
  p1Gender: number;
  p2Gender: number;
  p2Gender2: number;
  p1Level2: number;
  p1Gender2: number;
  p1BattlerId: number;
  p1BattlerId2: number;
  lastMoveAttacker: number;
  lastMoveTarget: number;
  availableItems: number[];
  partyData: PartyMemberState[];
  lastMessage: string;
}

export interface P2ActionPayload {
  actionType: 0 | 1 | 2 | 3;
  actionIndex: number;
  targetPartyIndex?: number;
  moveTarget?: number;
  itemId?: number;
}

export const SPECIES_NAMES: Record<number, string> = {
  25: 'Pikachu',
  63: 'Abra',
  74: 'Geodude',
  129: 'Magikarp',
  183: 'Marill',
  252: 'Treecko',
  253: 'Grovyle',
  254: 'Sceptile',
  255: 'Torchic',
  256: 'Combusken',
  257: 'Blaziken',
  258: 'Mudkip',
  259: 'Marshtomp',
  260: 'Swampert',
  261: 'Poochyena',
  262: 'Mightyena',
  263: 'Zigzagoon',
  264: 'Linoone',
  270: 'Lotad',
  271: 'Lombre',
  273: 'Seedot',
  274: 'Nuzleaf',
  276: 'Taillow',
  277: 'Swellow',
  278: 'Wingull',
  279: 'Pelipper',
  280: 'Ralts',
  281: 'Kirlia',
  282: 'Gardevoir',
  285: 'Shroomish',
  286: 'Breloom',
  296: 'Makuhita',
  297: 'Hariyama',
  299: 'Nosepass',
  304: 'Aron',
  305: 'Lairon',
  309: 'Electrike',
  310: 'Manectric',
  318: 'Carvanha',
  322: 'Numel',
  324: 'Torkoal',
  330: 'Flygon',
  334: 'Altaria',
  350: 'Milotic',
  359: 'Absol',
  373: 'Salamence',
  376: 'Metagross',
};

export interface MoveMeta {
  id: number;
  name: string;
  type: number;
  power: number;
  accuracy: number;
  pp: number;
  target: 'single' | 'spread' | 'self' | 'field_all';
  description: string;
}

export const GEN3_TYPES: Record<number, { name: string; color: string }> = {
  0: { name: 'Normal', color: '#9ca3af' },
  1: { name: 'Fighting', color: '#dc2626' },
  2: { name: 'Flying', color: '#818cf8' },
  3: { name: 'Poison', color: '#a855f7' },
  4: { name: 'Ground', color: '#d97706' },
  5: { name: 'Rock', color: '#a16207' },
  6: { name: 'Bug', color: '#84cc16' },
  7: { name: 'Ghost', color: '#6d28d9' },
  8: { name: 'Steel', color: '#64748b' },
  10: { name: 'Fire', color: '#ea580c' },
  11: { name: 'Water', color: '#2563eb' },
  12: { name: 'Grass', color: '#16a34a' },
  13: { name: 'Electric', color: '#eab308' },
  14: { name: 'Psychic', color: '#ec4899' },
  15: { name: 'Ice', color: '#06b6d4' },
  16: { name: 'Dragon', color: '#4f46e5' },
  17: { name: 'Dark', color: '#475569' },
};

const PHYSICAL_TYPE_IDS = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8]);

export function getMoveCategory(power: number, typeId: number): 'Physical' | 'Special' | 'Status' {
  if (!power || power <= 0) return 'Status';
  return PHYSICAL_TYPE_IDS.has(typeId) ? 'Physical' : 'Special';
}

export const MOVES_DB: Record<number, MoveMeta> = {
  10: { id: 10, name: 'Scratch', type: 0, power: 40, accuracy: 100, pp: 35, target: 'single', description: 'Scratches the foe with sharp claws.' },
  22: { id: 22, name: 'Vine Whip', type: 12, power: 35, accuracy: 100, pp: 10, target: 'single', description: 'Strikes the foe with slender, whiplike vines.' },
  33: { id: 33, name: 'Tackle', type: 0, power: 35, accuracy: 95, pp: 35, target: 'single', description: 'A full-body charge attack.' },
  39: { id: 39, name: 'Tail Whip', type: 0, power: 0, accuracy: 100, pp: 30, target: 'spread', description: 'Wags the tail to lower the foe\'s Defense.' },
  44: { id: 44, name: 'Bite', type: 17, power: 60, accuracy: 100, pp: 25, target: 'single', description: 'Bites with vicious fangs. May cause flinching.' },
  45: { id: 45, name: 'Growl', type: 0, power: 0, accuracy: 100, pp: 40, target: 'spread', description: 'Growls cutely to reduce both foes\' Attack.' },
  52: { id: 52, name: 'Ember', type: 10, power: 40, accuracy: 100, pp: 25, target: 'single', description: 'A weak fire attack that may inflict a burn.' },
  55: { id: 55, name: 'Water Gun', type: 11, power: 40, accuracy: 100, pp: 25, target: 'single', description: 'Squirts water to attack the target.' },
  57: { id: 57, name: 'Surf', type: 11, power: 95, accuracy: 100, pp: 15, target: 'spread', description: 'Creates a huge wave that crashes down on all foes.' },
  58: { id: 58, name: 'Ice Beam', type: 15, power: 95, accuracy: 100, pp: 10, target: 'single', description: 'Blasts the target with an icy beam that may freeze.' },
  71: { id: 71, name: 'Absorb', type: 12, power: 20, accuracy: 100, pp: 20, target: 'single', description: 'An attack that absorbs half the damage inflicted.' },
  85: { id: 85, name: 'Thunderbolt', type: 13, power: 95, accuracy: 100, pp: 15, target: 'single', description: 'A strong electrical attack that may paralyze.' },
  86: { id: 86, name: 'Thunder Wave', type: 13, power: 0, accuracy: 100, pp: 20, target: 'single', description: 'A weak jolt of electricity that paralyzes the foe.' },
  88: { id: 88, name: 'Rock Throw', type: 5, power: 50, accuracy: 90, pp: 15, target: 'single', description: 'Throws small rocks to strike the foe.' },
  89: { id: 89, name: 'Earthquake', type: 4, power: 100, accuracy: 100, pp: 10, target: 'field_all', description: 'A powerful quake that hits every grounded Pokemon on the field.' },
  94: { id: 94, name: 'Psychic', type: 14, power: 90, accuracy: 100, pp: 10, target: 'single', description: 'A strong telekinetic attack that may lower Sp. Def.' },
  98: { id: 98, name: 'Quick Attack', type: 0, power: 40, accuracy: 100, pp: 30, target: 'single', description: 'An extremely fast attack that always strikes first.' },
  106: { id: 106, name: 'Harden', type: 0, power: 0, accuracy: 100, pp: 30, target: 'self', description: 'Stiffens the body\'s muscles to raise Defense.' },
  182: { id: 182, name: 'Protect', type: 0, power: 0, accuracy: 100, pp: 10, target: 'self', description: 'Evades all attacks for one turn.' },
  209: { id: 209, name: 'Spark', type: 13, power: 65, accuracy: 100, pp: 20, target: 'single', description: 'An electrified tackle that may paralyze the target.' },
  247: { id: 247, name: 'Shadow Ball', type: 7, power: 80, accuracy: 100, pp: 15, target: 'single', description: 'Hurls a black blob that may lower Sp. Def.' },
  261: { id: 261, name: 'Will-O-Wisp', type: 10, power: 0, accuracy: 75, pp: 15, target: 'single', description: 'Inflicts a burn on the foe with intense fire.' },
  315: { id: 315, name: 'Overheat', type: 10, power: 140, accuracy: 90, pp: 5, target: 'single', description: 'Allows a full-power attack, sharply lowering Sp. Atk.' },
  317: { id: 317, name: 'Rock Tomb', type: 5, power: 50, accuracy: 80, pp: 10, target: 'single', description: 'Stops the foe from moving with rocks and lowers Speed.' },
  331: { id: 331, name: 'Bullet Seed', type: 12, power: 60, accuracy: 100, pp: 30, target: 'single', description: 'Fires sharp seeds rapidly at the selected target.' },
  332: { id: 332, name: 'Aerial Ace', type: 2, power: 60, accuracy: 100, pp: 20, target: 'single', description: 'An extremely speedy and unavoidable attack.' },
  348: { id: 348, name: 'Leaf Blade', type: 12, power: 70, accuracy: 100, pp: 15, target: 'single', description: 'Slashes the foe with a sharp leaf. High critical-hit ratio.' },
  352: { id: 352, name: 'Water Pulse', type: 11, power: 60, accuracy: 100, pp: 20, target: 'single', description: 'Attacks with ultrasonic waves that may confuse.' },
};

export interface ItemMeta {
  id: number;
  name: string;
  kind: 'heal' | 'status' | 'full_restore' | 'revive' | 'x_stat';
  healAmount?: number;
  description: string;
}

export const ITEMS_DB: Record<number, ItemMeta> = {
  13: { id: 13, name: 'Potion', kind: 'heal', healAmount: 20, description: 'Restores 20 HP to a single living Pokemon.' },
  19: { id: 19, name: 'Full Restore', kind: 'full_restore', description: 'Fully restores HP and heals any primary status problem.' },
  20: { id: 20, name: 'Max Potion', kind: 'heal', healAmount: 999, description: 'Fully restores the HP of a single living Pokemon.' },
  21: { id: 21, name: 'Hyper Potion', kind: 'heal', healAmount: 200, description: 'Restores 200 HP to a single living Pokemon.' },
  22: { id: 22, name: 'Super Potion', kind: 'heal', healAmount: 50, description: 'Restores 50 HP to a single living Pokemon.' },
  23: { id: 23, name: 'Full Heal', kind: 'status', description: 'Heals all primary status conditions (PSN/BRN/PAR/SLP/FRZ).' },
  24: { id: 24, name: 'Revive', kind: 'revive', description: 'Revives a fainted Pokemon with half its max HP.' },
  73: { id: 73, name: 'X Attack', kind: 'x_stat', description: 'Raises the active Pokemon\'s Attack stat in battle.' },
};

export const STATUS_META: Record<string, { label: string; bg: string; text: string }> = {
  PSN: { label: 'PSN', bg: 'bg-purple-700', text: 'text-white' },
  BRN: { label: 'BRN', bg: 'bg-orange-600', text: 'text-white' },
  PAR: { label: 'PAR', bg: 'bg-amber-500', text: 'text-slate-950' },
  SLP: { label: 'SLP', bg: 'bg-slate-600', text: 'text-white' },
  FRZ: { label: 'FRZ', bg: 'bg-cyan-600', text: 'text-white' },
};

export function getSpeciesName(id: number): string {
  return SPECIES_NAMES[id] || (id ? `Pokemon #${id}` : '---');
}

export function getMoveName(id: number): string {
  return MOVES_DB[id]?.name || (id ? `Move #${id}` : '---');
}

export function getItemName(id: number): string {
  return ITEMS_DB[id]?.name || (id ? `Item #${id}` : 'Empty');
}

export function getSpriteUrl(speciesId: number, back: boolean): string {
  if (!speciesId) return '';
  return back
    ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-iii/emerald/back/${speciesId}.png`
    : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-iii/emerald/${speciesId}.png`;
}

export function getGenderSymbol(genderByte: number): { symbol: string; colorClass: string } {
  if (genderByte === 0) return { symbol: '♂', colorClass: 'text-sky-600' };
  if (genderByte === 0xfe) return { symbol: '♀', colorClass: 'text-rose-500' };
  return { symbol: '', colorClass: '' };
}

export function isItemTargetValid(itemId: number, mon: PartyMemberState): { valid: boolean; reason: string } {
  const meta = ITEMS_DB[itemId];
  if (!meta) return { valid: true, reason: '' };
  if (!mon.species) return { valid: false, reason: 'Empty slot' };

  if (meta.kind === 'revive') {
    return mon.curHP === 0
      ? { valid: true, reason: 'Fainted — can revive' }
      : { valid: false, reason: 'Already conscious' };
  }
  if (mon.curHP === 0) {
    return { valid: false, reason: 'Fainted (needs Revive)' };
  }
  if (meta.kind === 'heal') {
    return mon.curHP < mon.maxHP
      ? { valid: true, reason: `Missing ${mon.maxHP - mon.curHP} HP` }
      : { valid: false, reason: 'HP already full' };
  }
  if (meta.kind === 'status') {
    return mon.status !== 'NONE'
      ? { valid: true, reason: `Cures ${mon.status}` }
      : { valid: false, reason: 'No status problem' };
  }
  if (meta.kind === 'full_restore') {
    return mon.curHP < mon.maxHP || mon.status !== 'NONE'
      ? { valid: true, reason: 'Restores HP & status' }
      : { valid: false, reason: 'Full HP & healthy' };
  }
  return { valid: true, reason: 'Active battler only' };
}

/**
 * Formats a ROM battle message from P2's opponent POV and appends the
 * ROM-exported real target in double battles (fixing cross-target & mirror bugs).
 */
export function formatBattleLogLine(rawMessage: string, state: BattleStatePayload): string {
  if (!rawMessage) return '';
  let text = rawMessage.trim();

  // Swap GBA POV ("Foe X" is P2's own mon; unprefixed P1 mon becomes "The opposing Y")
  const p1Names = [state.p1MonSpecies, state.p1MonSpecies2]
    .filter(Boolean)
    .map((id) => getSpeciesName(id));

  const hadFoePrefix = /^Foe\s+/i.test(text);
  if (hadFoePrefix) {
    text = text.replace(/^Foe\s+/i, '');
  } else {
    for (const p1Name of p1Names) {
      const re = new RegExp(`^${p1Name}\\b`, 'i');
      if (re.test(text) && !/^The opposing\s+/i.test(text)) {
        text = `The opposing ${text}`;
        break;
      }
    }
  }

  // Double-battle target annotation using real ROM-exported lastMoveTarget
  if (state.isDoubleBattle) {
    const match = /^(?:The opposing |Foe )?([A-Za-z0-9' -]+?) used ([A-Za-z' -]+?)!$/.exec(rawMessage.trim());
    if (match) {
      const moveName = match[2].toLowerCase();
      const moveMeta = Object.values(MOVES_DB).find((m) => m.name.toLowerCase() === moveName);
      const base = text.endsWith('!') ? text.slice(0, -1) : text;

      if (moveMeta?.target === 'self') return text;
      if (moveMeta?.target === 'spread') return `${base} on all opponents!`;
      if (moveMeta?.target === 'field_all') return `${base} on the whole field!`;

      if (state.lastMoveTarget !== undefined && state.lastMoveTarget <= 3) {
        const waitP2Battler = state.p1BattlerId === 0 ? 3 : 1;
        let targetSpecies = 0;
        const isP1Target = state.lastMoveTarget === 0 || state.lastMoveTarget === 2;
        if (isP1Target) {
          targetSpecies =
            state.lastMoveTarget === state.p1BattlerId ? state.p1MonSpecies : state.p1MonSpecies2;
        } else {
          targetSpecies =
            state.lastMoveTarget === waitP2Battler ? state.p2MonSpecies : state.p2MonSpecies2;
        }
        if (targetSpecies) {
          const targetLabel = isP1Target
            ? `The opposing ${getSpeciesName(targetSpecies)}`
            : getSpeciesName(targetSpecies);
          return `${base} on ${targetLabel}!`;
        }
      }
    }
  }

  return text;
}
