#ifndef GUARD_P2_BRIDGE_H
#define GUARD_P2_BRIDGE_H

#include "global.h"

/*
 * P2 Battle Bridge Header for pokeemerald
 * Zero link-cable dependency real-time opponent control via shared RAM buffers.
 */

/* P2 action types written into gP2ActionBuffer.actionType by the browser. */
#define P2_ACTION_SWITCH   1
#define P2_ACTION_ITEM     2
#define P2_ACTION_FORFEIT  3

/* Max trainer bag slots exported to the browser (mirrors MAX_TRAINER_ITEMS;
 * kept literal so this header stays dependency-free). */
#define P2_MAX_ITEMS 4

struct P2BattleState {
    u8 p2MonIndex;          /* o+0  Active P2 Pokemon slot 0-5 */
    u8 p2StatusCond;        /* o+1  Active P2 status condition */
    u16 p2MonSpecies;       /* o+2  Active P2 species (national dex) */
    u16 p2MonCurrentHP;     /* o+4  Active P2 current HP */
    u16 p2MonMaxHP;         /* o+6  Active P2 max HP */
    u16 p2Moves[4];         /* o+8  Active P2 move IDs */
    u8 p2PP[4];             /* o+16 Active P2 move PP */
    u8 p2PartyMaxHP[6];     /* o+20 P2 party max HP (exact when <= 255, else clamped) */
    u16 p2PartyHP[6];       /* o+26 P2 party current HP */
    u8 p1MonSpecies;        /* o+38 P1 species (national, low byte) */
    u8 p1StatusCond;        /* o+39 P1 status condition */
    u16 p1MonCurrentHP;     /* o+40 P1 current HP */
    u16 p1MonMaxHP;         /* o+42 P1 max HP */
    u16 p2PartySpeciesFull[6]; /* o+44 P2 party species (national dex) */
    u16 p1MonSpeciesFull;   /* o+56 P1 active species (national dex) */
    u8 p1PartyAlive;        /* o+58 P1 party alive count */
    u8 turnCount;           /* o+59 P2 decision-point turn counter */
    u8 p1Level;             /* o+60 P1 active mon level */
    u8 p2Level;             /* o+61 P2 active mon level */
    u8 p1Gender;            /* o+62 P1 gender byte (0=M, 0xFE=F, 0xFF=none) */
    u8 p2Gender;            /* o+63 P2 gender byte */
    char lastMessage[128];  /* o+64 Last fully-expanded battle message (gDisplayedStringBattle) */
    u16 msgSequenceId;      /* o+192 Monotonic message counter; bumps only when captured text changes */
    u16 availableItems[P2_MAX_ITEMS]; /* o+194 Opponent trainer bag (item ids, ITEM_NONE = empty slot) */
    u8 battleEnded;         /* o+202 Battle-end latch (set by "Player defeated/lost ..." or forfeit, reset by P2Bridge_Init) */
};

struct P2ActionResponse {
    u8 actionType;   /* 0 = Move, 1 = Switch (P2_ACTION_SWITCH), 2 = Bag item, 3 = Forfeit */
    u8 actionIndex;  /* 0-3 for Move slot, 0-5 for Party index, 0-3 for Bag slot */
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
bool8 P2Bridge_UseItem(u8 battlerId, u8 slotIndex);
void P2Bridge_Forfeit(void);
bool8 P2Bridge_IsForfeitPending(void);

#endif /* GUARD_P2_BRIDGE_H */
