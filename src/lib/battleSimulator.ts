import {
  BattleStatePayload,
  ITEMS_DB,
  MOVES_DB,
  P2ActionPayload,
  PartyMemberState,
  getMoveName,
  getSpeciesName,
} from './battleData';

export type SimulatorScenario =
  | 'singles'
  | 'doubles'
  | 'forced_switch'
  | 'bag_status'
  | 'drop_drill';

interface SimMon {
  species: number;
  level: number;
  gender: number;
  curHP: number;
  maxHP: number;
  status: string;
  stats: [number, number, number, number, number, number];
  moves: [number, number, number, number];
  pp: [number, number, number, number];
}

function makeMon(
  species: number,
  level: number,
  gender: number,
  maxHP: number,
  curHP: number,
  status: string,
  stats: [number, number, number, number, number, number],
  moves: [number, number, number, number]
): SimMon {
  return {
    species,
    level,
    gender,
    maxHP,
    curHP,
    status,
    stats,
    moves,
    pp: moves.map((id) => MOVES_DB[id]?.pp ?? 0) as [number, number, number, number],
  };
}

function toPartyMember(m?: SimMon): PartyMemberState {
  if (!m) {
    return {
      species: 0,
      level: 0,
      gender: 0xff,
      curHP: 0,
      maxHP: 0,
      status: 'NONE',
      stats: [0, 0, 0, 0, 0, 0],
      moves: [0, 0, 0, 0],
      pp: [0, 0, 0, 0],
      ppMax: [0, 0, 0, 0],
      types: [0, 0, 0, 0],
      powers: [0, 0, 0, 0],
      accuracy: [0, 0, 0, 0],
    };
  }
  return {
    species: m.species,
    level: m.level,
    gender: m.gender,
    curHP: m.curHP,
    maxHP: m.maxHP,
    status: m.status,
    stats: [...m.stats] as [number, number, number, number, number, number],
    moves: [...m.moves] as [number, number, number, number],
    pp: [...m.pp] as [number, number, number, number],
    ppMax: m.moves.map((id) => MOVES_DB[id]?.pp ?? 0) as [number, number, number, number],
    types: m.moves.map((id) => MOVES_DB[id]?.type ?? 0) as [number, number, number, number],
    powers: m.moves.map((id) => MOVES_DB[id]?.power ?? 0) as [number, number, number, number],
    accuracy: m.moves.map((id) => MOVES_DB[id]?.accuracy ?? 0) as [number, number, number, number],
  };
}

export interface SimulatorEngine {
  scenario: SimulatorScenario;
  p1Party: SimMon[];
  p2Party: SimMon[];
  p1Active: [number, number]; // [leftSlot, rightSlot]
  p2Active: [number, number]; // [leftSlot (battler 3), rightSlot (battler 1)]
  decidingP2Half: 0 | 1; // 0 = battler 3 (facing P1 left 0), 1 = battler 1 (facing P1 right 2)
  isDouble: boolean;
  forceSwitch: boolean;
  battleEnded: boolean;
  turnCount: number;
  msgSeq: number;
  items: number[];
  queuedP2FirstAction: P2ActionPayload | null;
  dropNextAction: boolean;
}

export function createSimulator(scenario: SimulatorScenario): {
  engine: SimulatorEngine;
  initialState: BattleStatePayload;
} {
  let engine: SimulatorEngine;

  if (scenario === 'doubles') {
    engine = {
      scenario,
      isDouble: true,
      forceSwitch: false,
      battleEnded: false,
      turnCount: 1,
      msgSeq: 1,
      items: [22, 19, 23, 0],
      decidingP2Half: 0,
      p1Active: [0, 1],
      p2Active: [0, 1],
      queuedP2FirstAction: null,
      dropNextAction: false,
      p1Party: [
        makeMon(258, 16, 0, 48, 48, 'NONE', [48, 28, 22, 19, 23, 22], [55, 33, 39, 106]), // Mudkip
        makeMon(263, 15, 0xfe, 42, 42, 'NONE', [42, 20, 21, 26, 17, 20], [33, 45, 98, 39]), // Zigzagoon (mirror match!)
        makeMon(278, 16, 0, 44, 44, 'NONE', [44, 18, 19, 31, 27, 20], [55, 332, 45, 182]), // Wingull
      ],
      p2Party: [
        makeMon(273, 16, 0, 46, 46, 'NONE', [46, 22, 25, 18, 20, 20], [331, 33, 106, 71]), // Seedot
        makeMon(263, 15, 0, 43, 43, 'NONE', [43, 21, 21, 27, 17, 20], [98, 45, 33, 39]), // Zigzagoon (mirror match!)
        makeMon(270, 16, 0xfe, 48, 48, 'NONE', [48, 19, 20, 18, 24, 26], [71, 55, 45, 182]), // Lotad
        makeMon(309, 17, 0, 49, 49, 'NONE', [49, 22, 20, 32, 30, 22], [209, 86, 98, 44]), // Electrike
      ],
    };
    return {
      engine,
      initialState: buildStateSnapshot(
        engine,
        1,
        'Twins Amy & Liv sent out Seedot and Zigzagoon! (Cross-target Mudkip or Zigzagoon to verify real RAM target logs.)',
        0xff,
        0xff
      ),
    };
  }

  if (scenario === 'forced_switch') {
    engine = {
      scenario,
      isDouble: false,
      forceSwitch: true,
      battleEnded: false,
      turnCount: 3,
      msgSeq: 1,
      items: [22, 24, 0, 0],
      decidingP2Half: 0,
      p1Active: [0, -1],
      p2Active: [0, -1],
      queuedP2FirstAction: null,
      dropNextAction: false,
      p1Party: [
        makeMon(256, 22, 0, 66, 51, 'NONE', [66, 44, 34, 35, 43, 34], [52, 98, 10, 315]), // Combusken
        makeMon(281, 20, 0xfe, 54, 54, 'NONE', [54, 24, 24, 30, 38, 32], [94, 86, 247, 182]), // Kirlia
      ],
      p2Party: [
        makeMon(299, 20, 0, 52, 0, 'NONE', [52, 28, 62, 18, 26, 45], [317, 88, 86, 106]), // Fainted Nosepass
        makeMon(304, 21, 0, 58, 44, 'PAR', [58, 38, 50, 20, 24, 24], [317, 33, 106, 88]), // Aron
        makeMon(278, 21, 0xfe, 56, 56, 'NONE', [56, 24, 24, 42, 35, 25], [352, 332, 182, 45]), // Wingull
      ],
    };
    return {
      engine,
      initialState: buildStateSnapshot(
        engine,
        1,
        'Foe Nosepass fainted!',
        0xff,
        0xff
      ),
    };
  }

  if (scenario === 'bag_status') {
    engine = {
      scenario,
      isDouble: false,
      forceSwitch: false,
      battleEnded: false,
      turnCount: 4,
      msgSeq: 1,
      items: [19, 22, 22, 24], // Full Restore, 2x Super Potion, Revive
      decidingP2Half: 0,
      p1Active: [0, -1],
      p2Active: [0, -1],
      queuedP2FirstAction: null,
      dropNextAction: false,
      p1Party: [
        makeMon(253, 26, 0, 74, 58, 'NONE', [74, 44, 36, 58, 52, 42], [348, 98, 71, 332]), // Grovyle
        makeMon(310, 26, 0, 76, 76, 'NONE', [76, 46, 38, 62, 60, 38], [85, 86, 44, 98]), // Manectric
      ],
      p2Party: [
        makeMon(324, 28, 0, 86, 34, 'PSN', [86, 54, 82, 22, 54, 46], [315, 52, 261, 182]), // Torkoal (damaged + PSN)
        makeMon(322, 25, 0xfe, 74, 0, 'NONE', [74, 42, 32, 24, 44, 34], [89, 52, 33, 106]), // Numel (fainted -> Revive!)
        makeMon(262, 25, 0, 72, 46, 'BRN', [72, 54, 42, 44, 38, 38], [44, 33, 45, 98]), // Mightyena (damaged + BRN)
      ],
    };
    return {
      engine,
      initialState: buildStateSnapshot(
        engine,
        1,
        'Foe Torkoal is hurt by poison! (Open Bag to test Full Restore on active mon, Super Potion or Revive on bench.)',
        0xff,
        0xff
      ),
    };
  }

  // Default: 'singles' or 'drop_drill'
  engine = {
    scenario,
    isDouble: false,
    forceSwitch: false,
    battleEnded: false,
    turnCount: 1,
    msgSeq: 1,
    items: [21, 23, 73, 0], // Hyper Potion, Full Heal, X Attack
    decidingP2Half: 0,
    p1Active: [0, -1],
    p2Active: [0, -1],
    queuedP2FirstAction: null,
    dropNextAction: scenario === 'drop_drill',
    p1Party: [
      makeMon(260, 36, 0, 128, 128, 'NONE', [128, 86, 74, 52, 72, 74], [57, 89, 58, 182]), // Swampert
      makeMon(277, 34, 0xfe, 94, 94, 'NONE', [94, 68, 50, 96, 42, 44], [332, 98, 33, 45]), // Swellow
      makeMon(282, 35, 0xfe, 102, 102, 'NONE', [102, 50, 52, 66, 98, 88], [94, 85, 247, 86]), // Gardevoir
    ],
    p2Party: [
      makeMon(334, 35, 0xfe, 108, 108, 'NONE', [108, 58, 72, 66, 62, 82], [332, 58, 89, 182]), // Altaria
      makeMon(310, 34, 0, 98, 98, 'NONE', [98, 60, 50, 86, 82, 52], [85, 86, 44, 98]), // Manectric
      makeMon(350, 36, 0xfe, 126, 126, 'NONE', [126, 52, 66, 68, 84, 98], [57, 58, 352, 182]), // Milotic
    ],
  };

  return {
    engine,
    initialState: buildStateSnapshot(
      engine,
      1,
      scenario === 'drop_drill'
        ? 'Drop Drill armed: your next click simulates an mGBA TCP drop mid-click so you can watch the 2.5s watchdog safely recover!'
        : 'Leader Winona sent out Altaria!',
      0xff,
      0xff
    ),
  };
}

export function buildStateSnapshot(
  engine: SimulatorEngine,
  waiting: number,
  lastMessage: string,
  lastMoveAttacker: number,
  lastMoveTarget: number
): BattleStatePayload {
  const activeIdx = engine.p2Active[engine.decidingP2Half];
  const partnerIdx = engine.isDouble ? engine.p2Active[engine.decidingP2Half === 0 ? 1 : 0] : -1;
  const p1FaceIdx = engine.p1Active[engine.decidingP2Half];
  const p1PartnerIdx = engine.isDouble ? engine.p1Active[engine.decidingP2Half === 0 ? 1 : 0] : -1;

  const p2Mon = engine.p2Party[activeIdx];
  const p2Mon2 = partnerIdx >= 0 ? engine.p2Party[partnerIdx] : undefined;
  const p1Mon = engine.p1Party[p1FaceIdx];
  const p1Mon2 = p1PartnerIdx >= 0 ? engine.p1Party[p1PartnerIdx] : undefined;

  const partyData: PartyMemberState[] = [];
  for (let i = 0; i < 6; i++) {
    partyData.push(toPartyMember(engine.p2Party[i]));
  }

  return {
    type: 'state',
    waiting: engine.battleEnded ? 0 : waiting,
    msgSequenceId: engine.msgSeq,
    battleEnded: engine.battleEnded ? 1 : 0,
    isDoubleBattle: engine.isDouble ? 1 : 0,
    forceSwitch: engine.forceSwitch ? 1 : 0,
    p2MonIndex: activeIdx,
    p2MonIndex2: partnerIdx >= 0 ? partnerIdx : 0xff,
    p2StatusCond: p2Mon?.status ?? 'NONE',
    p2StatusCond2: p2Mon2?.status ?? 'NONE',
    p2MonSpecies: p2Mon?.species ?? 0,
    p2MonSpecies2: p2Mon2?.species ?? 0,
    p2MonCurrentHP: p2Mon?.curHP ?? 0,
    p2MonMaxHP: p2Mon?.maxHP ?? 0,
    p2MonCurrentHP2: p2Mon2?.curHP ?? 0,
    p2MonMaxHP2: p2Mon2?.maxHP ?? 0,
    p2Moves: p2Mon ? ([...p2Mon.moves] as [number, number, number, number]) : [0, 0, 0, 0],
    p2Moves2: p2Mon2 ? ([...p2Mon2.moves] as [number, number, number, number]) : [0, 0, 0, 0],
    p2PP: p2Mon ? ([...p2Mon.pp] as [number, number, number, number]) : [0, 0, 0, 0],
    p2PP2: p2Mon2 ? ([...p2Mon2.pp] as [number, number, number, number]) : [0, 0, 0, 0],
    p2PartySpecies: partyData.map((m) => m.species),
    p2PartyMaxHP: partyData.map((m) => Math.min(255, m.maxHP)),
    p2PartyHP: partyData.map((m) => m.curHP),
    p1MonSpecies: p1Mon?.species ?? 0,
    p1MonSpecies2: p1Mon2?.species ?? 0,
    p1StatusCond: p1Mon?.status ?? 'NONE',
    p1StatusCond2: p1Mon2?.status ?? 'NONE',
    p1MonCurrentHP: p1Mon?.curHP ?? 0,
    p1MonMaxHP: p1Mon?.maxHP ?? 0,
    p1MonCurrentHP2: p1Mon2?.curHP ?? 0,
    p1MonMaxHP2: p1Mon2?.maxHP ?? 0,
    p1PartyAlive: engine.p1Party.filter((m) => m.curHP > 0).length,
    turnCount: engine.turnCount,
    p1Level: p1Mon?.level ?? 0,
    p2Level: p2Mon?.level ?? 0,
    p2Level2: p2Mon2?.level ?? 0,
    p1Gender: p1Mon?.gender ?? 0xff,
    p2Gender: p2Mon?.gender ?? 0xff,
    p2Gender2: p2Mon2?.gender ?? 0xff,
    p1Level2: p1Mon2?.level ?? 0,
    p1Gender2: p1Mon2?.gender ?? 0xff,
    p1BattlerId: engine.isDouble ? (engine.decidingP2Half === 0 ? 0 : 2) : 0xff,
    p1BattlerId2: engine.isDouble ? (engine.decidingP2Half === 0 ? 2 : 0) : 0xff,
    lastMoveAttacker,
    lastMoveTarget,
    availableItems: [...engine.items],
    partyData,
    lastMessage,
  };
}

function calcDamage(attacker: SimMon, defender: SimMon, moveId: number): number {
  const meta = MOVES_DB[moveId];
  if (!meta || meta.power <= 0) return 0;
  const base = Math.round(((2 * attacker.level) / 5 + 2) * meta.power * 0.16);
  const variance = 0.88 + Math.random() * 0.22;
  return Math.max(5, Math.min(defender.curHP, Math.round(base * variance)));
}

/**
 * Resolves a P2 action into a sequence of realistic ROM-confirmed state frames
 * (matching how mGBA streams mid-turn messages and then waiting=1 for the next prompt).
 */
export function resolveSimulatorAction(
  engine: SimulatorEngine,
  action: P2ActionPayload
): {
  dropped: boolean;
  frames: BattleStatePayload[];
} {
  if (engine.dropNextAction) {
    engine.dropNextAction = false;
    return { dropped: true, frames: [] };
  }

  const frames: BattleStatePayload[] = [];
  const pushFrame = (waiting: number, msg: string, attacker = 0xff, target = 0xff) => {
    engine.msgSeq = engine.msgSeq >= 0xffff ? 1 : engine.msgSeq + 1;
    frames.push(buildStateSnapshot(engine, waiting, msg, attacker, target));
  };

  // 1. Forfeit
  if (action.actionType === 3) {
    engine.battleEnded = true;
    engine.forceSwitch = false;
    pushFrame(0, 'Player 2 has forfeited the battle!');
    return { dropped: false, frames };
  }

  // 2. Forced Switch
  if (engine.forceSwitch && action.actionType === 1) {
    const slot = action.actionIndex;
    const chosen = engine.p2Party[slot];
    if (!chosen || chosen.curHP <= 0) {
      pushFrame(1, 'Choose a healthy Pokemon to switch in.');
      return { dropped: false, frames };
    }
    engine.p2Active[engine.decidingP2Half] = slot;
    engine.forceSwitch = false;
    engine.turnCount += 1;
    pushFrame(1, `Leader sent out ${getSpeciesName(chosen.species)}!`);
    return { dropped: false, frames };
  }

  // In Doubles, prompt battler 3 (half 0) first, then battler 1 (half 1) if alive before executing turn
  if (engine.isDouble && engine.decidingP2Half === 0) {
    const partnerSlot = engine.p2Active[1];
    if (partnerSlot >= 0 && engine.p2Party[partnerSlot]?.curHP > 0) {
      engine.queuedP2FirstAction = action;
      engine.decidingP2Half = 1;
      pushFrame(
        1,
        `Select action for partner ${getSpeciesName(engine.p2Party[partnerSlot].species)}.`
      );
      return { dropped: false, frames };
    }
  }

  const actionsToRun: Array<{ half: 0 | 1; act: P2ActionPayload }> = [];
  if (engine.isDouble && engine.queuedP2FirstAction) {
    actionsToRun.push({ half: 0, act: engine.queuedP2FirstAction });
    actionsToRun.push({ half: 1, act: action });
    engine.queuedP2FirstAction = null;
    engine.decidingP2Half = 0;
  } else {
    actionsToRun.push({ half: engine.decidingP2Half, act: action });
  }

  // Execute P2 actions
  for (const { half, act } of actionsToRun) {
    const p2Slot = engine.p2Active[half];
    const p2Mon = engine.p2Party[p2Slot];
    if (!p2Mon || p2Mon.curHP <= 0) continue;
    const p2BattlerId = half === 0 ? 3 : 1;

    if (act.actionType === 1) {
      const nextSlot = act.actionIndex;
      const nextMon = engine.p2Party[nextSlot];
      if (nextMon && nextMon.curHP > 0 && nextSlot !== p2Slot) {
        engine.p2Active[half] = nextSlot;
        pushFrame(0, `Foe Trainer withdrew ${getSpeciesName(p2Mon.species)}!`);
        pushFrame(0, `Foe Trainer sent out ${getSpeciesName(nextMon.species)}!`);
      }
    } else if (act.actionType === 2) {
      const bagSlot = act.actionIndex;
      const itemId = engine.items[bagSlot];
      const meta = ITEMS_DB[itemId];
      if (itemId && meta) {
        engine.items[bagSlot] = 0;
        const targetSlot =
          act.targetPartyIndex === undefined || act.targetPartyIndex === 0xff
            ? p2Slot
            : act.targetPartyIndex;
        const targetMon = engine.p2Party[targetSlot];
        if (targetMon) {
          if (meta.kind === 'revive') {
            targetMon.curHP = Math.max(1, Math.floor(targetMon.maxHP / 2));
            targetMon.status = 'NONE';
            pushFrame(
              0,
              `Foe Trainer used ${meta.name} on ${getSpeciesName(targetMon.species)}! It recovered from fainting!`
            );
          } else if (meta.kind === 'full_restore') {
            targetMon.curHP = targetMon.maxHP;
            targetMon.status = 'NONE';
            pushFrame(
              0,
              `Foe Trainer used ${meta.name} on ${getSpeciesName(targetMon.species)}!`
            );
          } else if (meta.kind === 'heal') {
            targetMon.curHP = Math.min(targetMon.maxHP, targetMon.curHP + (meta.healAmount ?? 50));
            pushFrame(
              0,
              `Foe Trainer used ${meta.name} on ${getSpeciesName(targetMon.species)}!`
            );
          } else if (meta.kind === 'status') {
            targetMon.status = 'NONE';
            pushFrame(
              0,
              `Foe Trainer used ${meta.name}! ${getSpeciesName(targetMon.species)}'s status was cured!`
            );
          } else {
            pushFrame(
              0,
              `Foe Trainer used ${meta.name}! Foe ${getSpeciesName(targetMon.species)}'s Attack rose!`
            );
          }
        }
      }
    } else if (act.actionType === 0) {
      const moveSlot = act.actionIndex;
      const moveId = p2Mon.moves[moveSlot] || p2Mon.moves[0];
      if (p2Mon.pp[moveSlot] > 0) p2Mon.pp[moveSlot] -= 1;
      const meta = MOVES_DB[moveId];

      // Resolve real target battler ID (0 = P1 left, 2 = P1 right)
      let targetBattler = half === 0 ? 0 : 2;
      if (engine.isDouble && act.moveTarget !== undefined && (act.moveTarget === 0 || act.moveTarget === 2)) {
        targetBattler = act.moveTarget;
      }
      const targetHalf = targetBattler === 0 ? 0 : 1;
      let targetMon = engine.p1Party[engine.p1Active[targetHalf]];
      if (!targetMon || targetMon.curHP <= 0) {
        const altHalf = targetHalf === 0 ? 1 : 0;
        if (engine.isDouble && engine.p1Active[altHalf] >= 0 && engine.p1Party[engine.p1Active[altHalf]]?.curHP > 0) {
          targetBattler = altHalf === 0 ? 0 : 2;
          targetMon = engine.p1Party[engine.p1Active[altHalf]];
        }
      }

      if (meta?.target === 'self') {
        pushFrame(0, `Foe ${getSpeciesName(p2Mon.species)} used ${getMoveName(moveId)}!`, p2BattlerId, p2BattlerId);
      } else if (meta?.target === 'spread' || meta?.target === 'field_all') {
        pushFrame(0, `Foe ${getSpeciesName(p2Mon.species)} used ${getMoveName(moveId)}!`, p2BattlerId, targetBattler);
        const halves = engine.isDouble ? [0, 1] : [0];
        for (const h of halves) {
          const foe = engine.p1Party[engine.p1Active[h]];
          if (foe && foe.curHP > 0 && meta.power > 0) {
            const dmg = calcDamage(p2Mon, foe, moveId);
            foe.curHP = Math.max(0, foe.curHP - dmg);
            if (foe.curHP === 0) {
              pushFrame(0, `${getSpeciesName(foe.species)} fainted!`);
            }
          }
        }
      } else if (targetMon && targetMon.curHP > 0) {
        pushFrame(0, `Foe ${getSpeciesName(p2Mon.species)} used ${getMoveName(moveId)}!`, p2BattlerId, targetBattler);
        if (meta && meta.power > 0) {
          const dmg = calcDamage(p2Mon, targetMon, moveId);
          targetMon.curHP = Math.max(0, targetMon.curHP - dmg);
          if (targetMon.curHP === 0) {
            pushFrame(0, `${getSpeciesName(targetMon.species)} fainted!`);
          }
        } else if (moveId === 86 && targetMon.status === 'NONE') {
          targetMon.status = 'PAR';
          pushFrame(0, `${getSpeciesName(targetMon.species)} is paralyzed! It may be unable to move!`);
        } else if (moveId === 261 && targetMon.status === 'NONE') {
          targetMon.status = 'BRN';
          pushFrame(0, `${getSpeciesName(targetMon.species)} was burned!`);
        }
      }
    }
  }

  // Auto-send P1 replacements if any active P1 mon fainted
  const p1Halves = engine.isDouble ? [0, 1] : [0];
  for (const h of p1Halves) {
    const slot = engine.p1Active[h];
    if (slot >= 0 && engine.p1Party[slot]?.curHP === 0) {
      const nextP1 = engine.p1Party.findIndex(
        (m, idx) => m.curHP > 0 && idx !== engine.p1Active[0] && idx !== engine.p1Active[1]
      );
      if (nextP1 >= 0) {
        engine.p1Active[h] = nextP1;
        pushFrame(0, `May sent out ${getSpeciesName(engine.p1Party[nextP1].species)}!`);
      }
    }
  }

  // Check if P1 wiped
  if (engine.p1Party.every((m) => m.curHP === 0)) {
    engine.battleEnded = true;
    pushFrame(0, 'May lost against Player 2!');
    return { dropped: false, frames };
  }

  // P1 counter-attacks (with deliberate cross-target in doubles to demonstrate real RAM target logs!)
  for (const h of p1Halves) {
    const p1Slot = engine.p1Active[h];
    const p1Mon = engine.p1Party[p1Slot];
    if (!p1Mon || p1Mon.curHP <= 0) continue;
    const p1BattlerId = h === 0 ? 0 : 2;
    const moveId = p1Mon.moves[0];
    const meta = MOVES_DB[moveId];

    // In doubles, intentionally cross-target occasionally so P2 sees accurate diagonal target logs
    let targetP2Half: 0 | 1 = engine.isDouble ? (engine.turnCount % 2 === 1 ? (h === 0 ? 1 : 0) : (h as 0 | 1)) : 0;
    let targetP2 = engine.p2Party[engine.p2Active[targetP2Half]];
    if (!targetP2 || targetP2.curHP <= 0) {
      targetP2Half = targetP2Half === 0 ? 1 : 0;
      targetP2 = engine.p2Party[engine.p2Active[targetP2Half]];
    }
    if (!targetP2 || targetP2.curHP <= 0) continue;
    const targetBattlerId = targetP2Half === 0 ? 3 : 1;

    pushFrame(0, `${getSpeciesName(p1Mon.species)} used ${getMoveName(moveId)}!`, p1BattlerId, targetBattlerId);
    if (meta && meta.power > 0) {
      const dmg = Math.max(6, Math.round(calcDamage(p1Mon, targetP2, moveId) * 0.85));
      targetP2.curHP = Math.max(0, targetP2.curHP - dmg);
      if (targetP2.curHP === 0) {
        pushFrame(0, `Foe ${getSpeciesName(targetP2.species)} fainted!`);
      }
    }
  }

  // Check P2 wipe or forced switch
  if (engine.p2Party.every((m) => m.curHP === 0)) {
    engine.battleEnded = true;
    pushFrame(0, 'May defeated Player 2!');
    return { dropped: false, frames };
  }

  const p2Halves: Array<0 | 1> = engine.isDouble ? [0, 1] : [0];
  for (const h of p2Halves) {
    const slot = engine.p2Active[h];
    if (slot >= 0 && engine.p2Party[slot]?.curHP === 0) {
      const hasBench = engine.p2Party.some(
        (m, idx) => m.curHP > 0 && idx !== engine.p2Active[0] && idx !== engine.p2Active[1]
      );
      if (hasBench) {
        engine.decidingP2Half = h;
        engine.forceSwitch = true;
        pushFrame(1, `Choose a replacement for ${getSpeciesName(engine.p2Party[slot].species)}.`);
        return { dropped: false, frames };
      }
    }
  }

  // Next turn prompt
  engine.turnCount += 1;
  engine.decidingP2Half =
    engine.isDouble && engine.p2Party[engine.p2Active[0]]?.curHP === 0 ? 1 : 0;
  pushFrame(
    1,
    `Turn ${engine.turnCount}: waiting for ${getSpeciesName(engine.p2Party[engine.p2Active[engine.decidingP2Half]].species)}'s command.`
  );

  return { dropped: false, frames };
}
