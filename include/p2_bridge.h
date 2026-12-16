#ifndef GUARD_P2_BRIDGE_H
#define GUARD_P2_BRIDGE_H

#include "global.h"

/*
 * P2 Battle Bridge Header for pokeemerald (Revamped 624-byte EWRAM Contract)
 * Zero link-cable dependency real-time opponent control via shared RAM buffers.
 *
 * IMPORTANT: All struct padding is explicit so `make` (agbcc) and `make modern`
 * (arm-none-eabi-gcc) produce byte-for-byte identical offsets matching
 * tools/p2_bridge/mgba_bridge.lua.
 */

/* P2 action types written into gP2ActionBuffer.actionType by the browser. */
#define P2_ACTION_MOVE     0
#define P2_ACTION_SWITCH   1
#define P2_ACTION_ITEM     2
#define P2_ACTION_FORFEIT  3

/* Sentinel for active-mon item targeting / auto move targeting / unknown battler. */
#define P2_TARGET_AUTO     0xFF

/* Max trainer bag slots exported to the browser (mirrors MAX_TRAINER_ITEMS;
 * kept literal so this header stays dependency-free). */
#define P2_MAX_ITEMS       4

/*
 * Full per-slot party member inspection block (exact stride: 60 bytes).
 * stats[6] order matches pokeemerald internal order: [HP, Atk, Def, Spe, SpA, SpD].
 * status is the raw STATUS1_* bitmask (converted to string by Lua bridge).
 */
struct P2PartyMember {
    u16 species;            /* +0  National dex species ID (0 = empty/egg) */
    u8 level;               /* +2  Mon level */
    u8 gender;              /* +3  Gender byte (0=M, 0xFE=F, 0xFF=genderless) */
    u16 curHP;              /* +4  Current HP */
    u16 maxHP;              /* +6  Max HP */
    u16 status;             /* +8  Raw Gen 3 STATUS1_* bitmask (low 16 bits) */
    u16 stats[6];           /* +10 [HP, Atk, Def, Spe, SpA, SpD] */
    u16 moves[4];           /* +22 Move IDs (1..354) */
    u8 pp[4];               /* +30 Current PP per move */
    u8 ppMax[4];            /* +34 Max PP per move */
    u8 types[4];            /* +38 Move type IDs (TYPE_*) */
    u16 powers[4];          /* +42 Move base power */
    u16 accuracy[4];        /* +50 Move accuracy */
    u8 pad[2];              /* +58 Explicit padding -> exact 60-byte stride */
};

/*
 * Shared EWRAM battle state snapshot (624 bytes, 4-byte aligned).
 *
 * Design invariant for doubles:
 *   - mon1 fields ALWAYS describe the WAITING P2 battler and its directly
 *     opposing P1 battler (p1BattlerId).
 *   - mon2 fields describe the partner on each side (zeroed / 0xFF in singles).
 */
struct P2BattleState {
    u8 p2MonIndex;                  /* o+0   Active P2 Pokemon party slot 0-5 */
    char p2StatusCond[5];           /* o+1   NUL-terminated "SLP"/"PSN"/"BRN"/"FRZ"/"PAR"/"NONE" */
    u16 p2MonSpecies;               /* o+6   Active P2 species (national dex) */
    u16 p2MonCurrentHP;             /* o+8   Active P2 current HP */
    u16 p2MonMaxHP;                 /* o+10  Active P2 max HP */
    u16 p2Moves[4];                 /* o+12  Active P2 move IDs */
    u8 p2PP[4];                     /* o+20  Active P2 move PP */
    u8 p2PartyMaxHP[6];             /* o+24  P2 party max HP (clamped at 255; exact in partyData) */
    u16 p2PartyHP[6];               /* o+30  P2 party current HP */
    u8 p1MonSpecies;                /* o+42  P1 species (national, low byte - legacy) */
    char p1StatusCond[5];           /* o+43  NUL-terminated status string */
    u16 p1MonCurrentHP;             /* o+48  P1 current HP */
    u16 p1MonMaxHP;                 /* o+50  P1 max HP */
    u16 p2PartySpeciesFull[6];      /* o+52  P2 party species (national dex) */
    u16 p1MonSpeciesFull;           /* o+64  P1 active species (national dex) */
    u8 p1PartyAlive;                /* o+66  P1 party alive count */
    u8 turnCount;                   /* o+67  P2 decision-point turn counter */
    u8 p1Level;                     /* o+68  P1 active mon level */
    u8 p2Level;                     /* o+69  P2 active mon level */
    u8 p1Gender;                    /* o+70  P1 gender byte (0=M, 0xFE=F, 0xFF=none) */
    u8 p2Gender;                    /* o+71  P2 gender byte */
    char lastMessage[128];          /* o+72  Last expanded ASCII battle message */
    u16 msgSequenceId;              /* o+200 Monotonic message counter (1..0xFFFF, wraps skipping 0) */
    u16 availableItems[P2_MAX_ITEMS]; /* o+202 Opponent trainer live bag (ITEM_NONE = empty) */
    u8 battleEnded;                 /* o+210 Battle-end latch (1 = battle over, reset by Init) */
    u8 itemTargetSlot;              /* o+211 Latched bench party slot for item script (0xFF = active) */
    u8 isDoubleBattle;              /* o+212 1 if BATTLE_TYPE_DOUBLE, else 0 */
    u8 forceSwitch;                 /* o+213 1 when P2 must pick a fainted/forced-out replacement */
    u8 p2MonIndex2;                 /* o+214 Partner P2 party slot (0xFF in singles) */
    char p2StatusCond2[7];          /* o+215 Partner P2 NUL-terminated status string */
    u16 p2MonSpecies2;              /* o+222 Partner P2 species (national dex) */
    u16 p2MonCurrentHP2;            /* o+224 Partner P2 current HP */
    u16 p2MonMaxHP2;                /* o+226 Partner P2 max HP */
    u16 p2Moves2[4];                /* o+228 Partner P2 move IDs */
    u8 p2PP2[4];                    /* o+236 Partner P2 move PP */
    u8 p2Level2;                    /* o+240 Partner P2 level */
    u8 p2Gender2;                   /* o+241 Partner P2 gender */
    u16 p1MonSpecies2;              /* o+242 Partner P1 species (national dex) */
    u16 p1MonCurrentHP2;            /* o+244 Partner P1 current HP */
    u16 p1MonMaxHP2;                /* o+246 Partner P1 max HP */
    char p1StatusCond2[7];          /* o+248 Partner P1 NUL-terminated status string */
    u8 p1Level2;                    /* o+255 Partner P1 level */
    u8 p1Gender2;                   /* o+256 Partner P1 gender */
    u8 p1BattlerId;                 /* o+257 P1 battler ID (0/2) facing waiting P2 mon (0xFF singles) */
    u8 p1BattlerId2;                /* o+258 Partner P1 battler ID (0/2, 0xFF singles) */
    u8 pad259;                      /* o+259 Explicit alignment padding */
    struct P2PartyMember partyData[6]; /* o+260 Full P2 party inspection table (360 bytes) */
    u8 lastMoveAttacker;            /* o+620 Real gBattlerAttacker for lastMessage (0..3 or 0xFF) */
    u8 lastMoveTarget;              /* o+621 Real gBattlerTarget for lastMessage (0..3 or 0xFF) */
    u8 pad622[2];                   /* o+622 Explicit padding -> 624 bytes total */
};

/*
 * Shared EWRAM action response written by mgba_bridge.lua (8 bytes).
 * actionSeq is a rolling freshness counter (1..255, never 0) checked against
 * sP2ConsumedActionSeq in battle_controller_opponent.c so stale/re-delivered
 * actions are ignored and cleanly re-prompt instead of auto-playing.
 */
struct P2ActionResponse {
    u8 actionType;          /* o+0  0=Move, 1=Switch, 2=Item, 3=Forfeit */
    u8 actionIndex;         /* o+1  0-3 Move slot, 0-5 Party index, 0-3 Bag slot */
    u8 targetPartyIndex;    /* o+2  0-5 Bench party index for items, 0xFF = active mon */
    u8 moveTarget;          /* o+3  0/2 P1 battler ID in doubles, 0xFF = auto */
    u16 itemId;             /* o+4  Item ID sanity check (0 = trust slot index) */
    u8 actionSeq;           /* o+6  Rolling freshness counter (1..255) */
    u8 pad;                 /* o+7  Explicit padding -> 8 bytes total */
};

extern volatile u8 gP2WaitingForInput;
extern volatile u8 gP2ModeEnabled;
extern struct P2BattleState gP2StateBuffer;
extern struct P2ActionResponse gP2ActionBuffer;

void P2Bridge_Init(void);
void P2Bridge_CaptureMessage(void);
void P2Bridge_UpdateState(u8 battlerId);
bool8 P2Bridge_IsWaitingForInput(void);
void P2Bridge_ClearWaiting(void);
bool8 P2Bridge_UseItem(u8 battlerId, u8 slotIndex, u8 targetPartyIndex, u16 expectedItemId);
u8 P2Bridge_ConsumeItemTargetSlot(void);
void P2Bridge_Forfeit(void);
bool8 P2Bridge_IsForfeitPending(void);

#endif /* GUARD_P2_BRIDGE_H */
