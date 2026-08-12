#ifndef GUARD_P2_BRIDGE_H
#define GUARD_P2_BRIDGE_H

#include "global.h"

/*
 * P2 Battle Bridge Header for pokeemerald
 * Zero link-cable dependency real-time opponent control via shared RAM buffers.
 */

struct P2BattleState {
    u8 p2MonIndex;          /* Active P2 Pokemon slot 0-5 */
    u8 p2StatusCond;        /* Active P2 Status condition */
    u16 p2MonSpecies;       /* Active P2 Pokemon species ID */
    u16 p2MonCurrentHP;     /* Active P2 Pokemon current HP */
    u16 p2MonMaxHP;         /* Active P2 Pokemon max HP */
    u16 p2Moves[4];         /* Active P2 Pokemon move IDs */
    u8 p2PP[4];             /* Active P2 Pokemon move PP */
    u8 p2PartyMaxHP[6];     /* P2 Party max HP (exact when <= 255, else clamped to 255) */
    u16 p2PartyHP[6];       /* P2 Party current HP values */
    u8 p1MonSpecies;        /* P1 Active Pokemon species ID (national dex, lower 8 bits) */
    u8 p1StatusCond;        /* P1 Active Pokemon status condition */
    u16 p1MonCurrentHP;     /* P1 Active Pokemon current HP */
    u16 p1MonMaxHP;         /* P1 Active Pokemon max HP */
    u16 p2PartySpeciesFull[6]; /* Full 16-bit P2 party species (national dex IDs) */
    u16 p1MonSpeciesFull;   /* Full 16-bit P1 active species (national dex ID) */
    u8 p1PartyAlive;        /* P1 party alive count (party size minus fainted) */
};

struct P2ActionResponse {
    u8 actionType;   /* 0 = Move, 1 = Switch */
    u8 actionIndex;  /* 0-3 for Move slot, 0-5 for Party index */
};

extern volatile u8 gP2WaitingForInput;
extern volatile u8 gP2ModeEnabled;
extern struct P2BattleState gP2StateBuffer;
extern struct P2ActionResponse gP2ActionBuffer;

void P2Bridge_Init(void);
void P2Bridge_UpdateState(u8 battlerId);
bool8 P2Bridge_IsWaitingForInput(void);
void P2Bridge_ClearWaiting(void);

#endif /* GUARD_P2_BRIDGE_H */
