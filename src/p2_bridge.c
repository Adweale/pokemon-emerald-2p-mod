#include "global.h"
#include "battle.h"
#include "battle_ai_switch_items.h"
#include "battle_controllers.h"
#include "battle_message.h"
#include "battle_setup.h"
#include "data.h"
#include "item.h"
#include "pokemon.h"
#include "p2_bridge.h"

#include "constants/battle.h"
#include "constants/item_effects.h"
#include "constants/items.h"
#include "constants/moves.h"
#include "constants/species.h"

/*
 * P2 Battle Bridge Source File (Revamped 624-byte EWRAM Contract)
 * Shared RAM buffer definitions and state sync logic for mGBA bridge.
 *
 * NOTE (EWRAM NOLOAD): pokeemerald's linker script places the `ewram_data`
 * section with (NOLOAD), so EWRAM always boots zeroed and initializer values
 * are never applied at runtime. The "= 0" initializers are still REQUIRED:
 * without them agbcc emits COMMON symbols, which the linker places in IWRAM.
 * gP2ModeEnabled is enabled at runtime by the mGBA bridge (writes 1 on attach)
 * and by P2Bridge_Init at battle start.
 */

EWRAM_DATA volatile u8 gP2WaitingForInput = 0;
EWRAM_DATA volatile u8 gP2ModeEnabled = 0;
EWRAM_DATA struct P2BattleState gP2StateBuffer = {0};
EWRAM_DATA struct P2ActionResponse gP2ActionBuffer = {0};
static EWRAM_DATA bool8 sP2ForfeitPending = 0;

static void P2Bridge_CopyStr(char *dst, const char *src, u32 maxLen)
{
    u32 i;
    if (maxLen == 0)
        return;
    for (i = 0; i < maxLen - 1 && src[i] != '\0'; i++)
        dst[i] = src[i];
    dst[i] = '\0';
}

/* Convert Gen 3 STATUS1_* bitmask to explicit NUL-terminated wire string so
 * the browser never interprets raw status bits. */
static void P2Bridge_GetStatusString(u32 status1, char *dst, u32 dstSize)
{
    if (status1 & STATUS1_SLEEP)
        P2Bridge_CopyStr(dst, "SLP", dstSize);
    else if (status1 & STATUS1_PSN_ANY)
        P2Bridge_CopyStr(dst, "PSN", dstSize);
    else if (status1 & STATUS1_BURN)
        P2Bridge_CopyStr(dst, "BRN", dstSize);
    else if (status1 & STATUS1_FREEZE)
        P2Bridge_CopyStr(dst, "FRZ", dstSize);
    else if (status1 & STATUS1_PARALYSIS)
        P2Bridge_CopyStr(dst, "PAR", dstSize);
    else
        P2Bridge_CopyStr(dst, "NONE", dstSize);
}

static void P2Bridge_ClearDoublesState(void)
{
    u8 i;

    gP2StateBuffer.isDoubleBattle = 0;
    gP2StateBuffer.p2MonIndex2 = P2_TARGET_AUTO;
    P2Bridge_CopyStr(gP2StateBuffer.p2StatusCond2, "NONE", sizeof(gP2StateBuffer.p2StatusCond2));
    gP2StateBuffer.p2MonSpecies2 = 0;
    gP2StateBuffer.p2MonCurrentHP2 = 0;
    gP2StateBuffer.p2MonMaxHP2 = 0;
    for (i = 0; i < MAX_MON_MOVES; i++)
    {
        gP2StateBuffer.p2Moves2[i] = MOVE_NONE;
        gP2StateBuffer.p2PP2[i] = 0;
    }
    gP2StateBuffer.p2Level2 = 0;
    gP2StateBuffer.p2Gender2 = MON_GENDERLESS;
    gP2StateBuffer.p1MonSpecies2 = 0;
    gP2StateBuffer.p1MonCurrentHP2 = 0;
    gP2StateBuffer.p1MonMaxHP2 = 0;
    P2Bridge_CopyStr(gP2StateBuffer.p1StatusCond2, "NONE", sizeof(gP2StateBuffer.p1StatusCond2));
    gP2StateBuffer.p1Level2 = 0;
    gP2StateBuffer.p1Gender2 = MON_GENDERLESS;
    gP2StateBuffer.p1BattlerId = P2_TARGET_AUTO;
    gP2StateBuffer.p1BattlerId2 = P2_TARGET_AUTO;
}

void P2Bridge_Init(void)
{
    gP2WaitingForInput = 0;
    gP2ModeEnabled = 1;
    gP2ActionBuffer.actionType = P2_ACTION_MOVE;
    gP2ActionBuffer.actionIndex = 0;
    gP2ActionBuffer.targetPartyIndex = P2_TARGET_AUTO;
    gP2ActionBuffer.moveTarget = P2_TARGET_AUTO;
    gP2ActionBuffer.itemId = ITEM_NONE;
    gP2StateBuffer.battleEnded = 0;
    gP2StateBuffer.itemTargetSlot = P2_TARGET_AUTO;
    gP2StateBuffer.forceSwitch = 0;
    gP2StateBuffer.lastMoveAttacker = P2_TARGET_AUTO;
    gP2StateBuffer.lastMoveTarget = P2_TARGET_AUTO;
    P2Bridge_ClearDoublesState();
    sP2ForfeitPending = FALSE;

    /* Zero turnCount here so intro lines broadcast turnCount=0 and the browser
     * logs "--- Turn 1 ---" on the first real message of the new battle. */
    gP2StateBuffer.turnCount = 0;

    /* The engine never zeroes gBattleResults between battles; reset here (once
     * per battle start in SetControllerToOpponent) so turns restart at 1. */
    gBattleResults.battleTurnCounter = 0;
}

/* pokeemerald uses INTERNAL species IDs (e.g. SPECIES_TREECKO == 277). Convert
 * explicitly to National Dex ID so the browser resolves names/sprites cleanly. */
static u16 P2Bridge_NationalSpecies(u16 species)
{
    if (species == SPECIES_NONE || species == SPECIES_EGG || species >= NUM_SPECIES)
        return 0;
    return SpeciesToNationalPokedexNum(species);
}

/* GBA font (charmap.txt) -> printable ASCII conversion. */
static u8 P2Bridge_GbaToAscii(u8 c)
{
    switch (c)
    {
        case 0x00: return ' ';
        case 0x2D: return '&';
        case 0x2E: return '+';
        case 0x35: return '=';
        case 0x36: return ';';
        case 0x5B: return '%';
        case 0x5C: return '(';
        case 0x5D: return ')';
        case 0x85: return '<';
        case 0x86: return '>';
        case 0xAB: return '!';
        case 0xAC: return '?';
        case 0xAD: return '.';
        case 0xAE: return '-';
        case 0xB4: return '\'';
        case 0xB8: return ',';
        case 0xB9: return '-';
        case 0xBA: return '/';
        case 0xF0: return ':';
        case 0xA1: case 0xA2: case 0xA3: case 0xA4: case 0xA5:
        case 0xA6: case 0xA7: case 0xA8: case 0xA9: case 0xAA:
            return '0' + (c - 0xA1);
        case 0xBB: case 0xBC: case 0xBD: case 0xBE: case 0xBF:
        case 0xC0: case 0xC1: case 0xC2: case 0xC3: case 0xC4:
        case 0xC5: case 0xC6: case 0xC7: case 0xC8: case 0xC9:
        case 0xCA: case 0xCB: case 0xCC: case 0xCD: case 0xCE:
        case 0xCF: case 0xD0: case 0xD1: case 0xD2: case 0xD3:
        case 0xD4:
            return 'A' + (c - 0xBB);
        case 0xD5: case 0xD6: case 0xD7: case 0xD8: case 0xD9:
        case 0xDA: case 0xDB: case 0xDC: case 0xDD: case 0xDE:
        case 0xDF: case 0xE0: case 0xE1: case 0xE2: case 0xE3:
        case 0xE4: case 0xE5: case 0xE6: case 0xE7: case 0xE8:
        case 0xE9: case 0xEA: case 0xEB: case 0xEC: case 0xED:
        case 0xEE:
            return 'a' + (c - 0xD5);
        default:
            return ' ';
    }
}

static bool8 P2Bridge_StartsWith(const u8 *s, const char *prefix)
{
    u32 i;
    for (i = 0; prefix[i] != '\0'; i++)
    {
        if (s[i] != (u8)prefix[i])
            return FALSE;
    }
    return TRUE;
}

static bool8 P2Bridge_Contains(const u8 *s, const char *needle)
{
    u32 i;
    u32 j;
    for (i = 0; s[i] != '\0'; i++)
    {
        for (j = 0; needle[j] != '\0' && s[i + j] == (u8)needle[j]; j++)
            ;
        if (needle[j] == '\0')
            return TRUE;
    }
    return FALSE;
}

static void P2Bridge_BumpMsgSeq(void)
{
    /* Rolling 1..0xFFFF counter (skips 0 so initial/reset state is distinct). */
    if (gP2StateBuffer.msgSequenceId >= 0xFFFF)
        gP2StateBuffer.msgSequenceId = 1;
    else
        gP2StateBuffer.msgSequenceId++;
}

/*
 * Called after every battle string is expanded for display (hooked into
 * BattleStringExpandPlaceholdersToDisplayedString).
 *
 * Fixes vs. original bridge:
 *  1. Unconditional msgSequenceId bump (never content-dedupes repeated lines
 *     like consecutive Tackles or identical recoil/weather hits).
 *  2. Player-name-agnostic battle-end detection: relies on gBattleOutcome != 0
 *     combined with victory/defeat message markers rather than hardcoding the
 *     trainer name "Player", so custom trainer names (May, Brendan, etc.)
 *     still latch shut and hide post-battle EXP/prize strings cleanly.
 *  3. Exports real gBattlerAttacker and gBattlerTarget whenever a move-use
 *     line is rendered so double-battle logs show the true target even on
 *     cross-targets and mirror matches.
 */
void P2Bridge_CaptureMessage(void)
{
    u32 j;
    const u8 *src = gDisplayedStringBattle;
    u8 ascii[129];
    bool8 isEndBanner = FALSE;

    if (!(gBattleTypeFlags & BATTLE_TYPE_TRAINER))
        return;

    if (gP2StateBuffer.battleEnded)
        return;

    /* In pokeemerald's charmap space is 0x00, so strings terminate at 0xFF (EOS). */
    for (j = 0; j < 127 && src[j] != 0xFF; j++)
        ascii[j] = P2Bridge_GbaToAscii(src[j]);
    ascii[j] = '\0';

    if (j == 0)
        return;

    /* P1's action-selection prompt is not for P2's eyes. */
    if (P2Bridge_StartsWith(ascii, "What will "))
        return;

    /* Hide P1 reward / progression strings (belt-and-suspenders before latch). */
    if (P2Bridge_Contains(ascii, "EXP. Points!")
        || P2Bridge_Contains(ascii, "grew to LV.")
        || P2Bridge_Contains(ascii, " learned ")
        || P2Bridge_Contains(ascii, "for winning!")
        || P2Bridge_Contains(ascii, "paid out"))
        return;

    /* Player-name-agnostic end-of-battle detection: log the final outcome
     * banner once, then latch shut so post-battle dialogue/EXP stay hidden. */
    if (gBattleOutcome != 0
        && (P2Bridge_Contains(ascii, " defeated ")
            || P2Bridge_Contains(ascii, " lost against ")
            || P2Bridge_Contains(ascii, " lost to ")
            || P2Bridge_Contains(ascii, " whited out")
            || P2Bridge_Contains(ascii, " scurried ")
            || P2Bridge_Contains(ascii, " forfeited ")))
    {
        isEndBanner = TRUE;
    }
    else if (P2Bridge_Contains(ascii, " defeated ")
             || P2Bridge_Contains(ascii, " lost against "))
    {
        isEndBanner = TRUE;
    }

    /* Export real move attacker/target for accurate doubles target logging. */
    if (P2Bridge_Contains(ascii, " used "))
    {
        gP2StateBuffer.lastMoveAttacker = (gBattlerAttacker < MAX_BATTLERS_COUNT)
            ? gBattlerAttacker : P2_TARGET_AUTO;
        gP2StateBuffer.lastMoveTarget = (gBattlerTarget < MAX_BATTLERS_COUNT)
            ? gBattlerTarget : P2_TARGET_AUTO;
    }
    else
    {
        gP2StateBuffer.lastMoveAttacker = P2_TARGET_AUTO;
        gP2StateBuffer.lastMoveTarget = P2_TARGET_AUTO;
    }

    for (j = 0; ascii[j] != '\0'; j++)
        gP2StateBuffer.lastMessage[j] = (char)ascii[j];
    gP2StateBuffer.lastMessage[j] = '\0';

    if (isEndBanner)
        gP2StateBuffer.battleEnded = TRUE;

    P2Bridge_BumpMsgSeq();
}

/* Fill the 6x60-byte P2 party inspection table from gEnemyParty. */
static void P2Bridge_FillPartyData(void)
{
    u8 i;
    u8 m;

    for (i = 0; i < PARTY_SIZE; i++)
    {
        struct Pokemon *mon = &gEnemyParty[i];
        struct P2PartyMember *dst = &gP2StateBuffer.partyData[i];
        u16 internalSpecies = GetMonData(mon, MON_DATA_SPECIES, NULL);

        if (internalSpecies == SPECIES_NONE || GetMonData(mon, MON_DATA_IS_EGG, NULL))
        {
            dst->species = 0;
            dst->level = 0;
            dst->gender = MON_GENDERLESS;
            dst->curHP = 0;
            dst->maxHP = 0;
            dst->status = 0;
            for (m = 0; m < 6; m++)
                dst->stats[m] = 0;
            for (m = 0; m < MAX_MON_MOVES; m++)
            {
                dst->moves[m] = MOVE_NONE;
                dst->pp[m] = 0;
                dst->ppMax[m] = 0;
                dst->types[m] = 0;
                dst->powers[m] = 0;
                dst->accuracy[m] = 0;
            }
            dst->pad[0] = 0;
            dst->pad[1] = 0;
            continue;
        }

        dst->species = P2Bridge_NationalSpecies(internalSpecies);
        dst->level = (u8)GetMonData(mon, MON_DATA_LEVEL, NULL);
        dst->gender = GetGenderFromSpeciesAndPersonality(
            internalSpecies, GetMonData(mon, MON_DATA_PERSONALITY, NULL));
        dst->curHP = (u16)GetMonData(mon, MON_DATA_HP, NULL);
        dst->maxHP = (u16)GetMonData(mon, MON_DATA_MAX_HP, NULL);
        dst->status = (u16)(GetMonData(mon, MON_DATA_STATUS, NULL) & 0xFFFF);

        /* Internal pokeemerald order: [HP, Atk, Def, Spe, SpA, SpD] */
        dst->stats[0] = dst->maxHP;
        dst->stats[1] = (u16)GetMonData(mon, MON_DATA_ATK, NULL);
        dst->stats[2] = (u16)GetMonData(mon, MON_DATA_DEF, NULL);
        dst->stats[3] = (u16)GetMonData(mon, MON_DATA_SPEED, NULL);
        dst->stats[4] = (u16)GetMonData(mon, MON_DATA_SPATK, NULL);
        dst->stats[5] = (u16)GetMonData(mon, MON_DATA_SPDEF, NULL);

        for (m = 0; m < MAX_MON_MOVES; m++)
        {
            u16 moveId = (u16)GetMonData(mon, MON_DATA_MOVE1 + m, NULL);
            u8 ppBonuses = (u8)GetMonData(mon, MON_DATA_PP_BONUSES, NULL);
            dst->moves[m] = moveId;
            if (moveId != MOVE_NONE && moveId < MOVES_COUNT)
            {
                dst->pp[m] = (u8)GetMonData(mon, MON_DATA_PP1 + m, NULL);
                dst->ppMax[m] = CalculatePPWithBonus(moveId, ppBonuses, m);
                dst->types[m] = gBattleMoves[moveId].type;
                dst->powers[m] = gBattleMoves[moveId].power;
                dst->accuracy[m] = gBattleMoves[moveId].accuracy;
            }
            else
            {
                dst->pp[m] = 0;
                dst->ppMax[m] = 0;
                dst->types[m] = 0;
                dst->powers[m] = 0;
                dst->accuracy[m] = 0;
            }
        }
        dst->pad[0] = 0;
        dst->pad[1] = 0;
    }
}

void P2Bridge_UpdateState(u8 battlerId)
{
    u8 i;
    u8 p1Battler = BATTLE_OPPOSITE(battlerId);
    struct BattlePokemon *p2Mon = &gBattleMons[battlerId];
    struct BattlePokemon *p1Mon = &gBattleMons[p1Battler];
    struct Pokemon *p2PartyMon;
    struct Pokemon *p1PartyMon;
    u16 p2Species;
    u16 p1Species;
    u16 p2InternalSpecies;
    u16 p1InternalSpecies;

    /* Party mon pointers (odd battler IDs are the opponent side). */
    p2PartyMon = (battlerId & 1) ? &gEnemyParty[gBattlerPartyIndexes[battlerId]]
                                 : &gPlayerParty[gBattlerPartyIndexes[battlerId]];
    p1PartyMon = (p1Battler & 1) ? &gEnemyParty[gBattlerPartyIndexes[p1Battler]]
                                 : &gPlayerParty[gBattlerPartyIndexes[p1Battler]];

    p2InternalSpecies = GetMonData(p2PartyMon, MON_DATA_SPECIES, NULL);
    p1InternalSpecies = GetMonData(p1PartyMon, MON_DATA_SPECIES, NULL);
    p2Species = P2Bridge_NationalSpecies(p2InternalSpecies);
    p1Species = P2Bridge_NationalSpecies(p1InternalSpecies);

    /* Active (waiting) P2 Mon */
    gP2StateBuffer.p2MonIndex = gBattlerPartyIndexes[battlerId];
    P2Bridge_GetStatusString(p2Mon->status1, gP2StateBuffer.p2StatusCond,
                             sizeof(gP2StateBuffer.p2StatusCond));
    gP2StateBuffer.p2MonSpecies = p2Species;
    gP2StateBuffer.p2MonCurrentHP = p2Mon->hp;
    gP2StateBuffer.p2MonMaxHP = p2Mon->maxHP;

    for (i = 0; i < MAX_MON_MOVES; i++)
    {
        gP2StateBuffer.p2Moves[i] = p2Mon->moves[i];
        gP2StateBuffer.p2PP[i] = p2Mon->pp[i];
    }

    /* P2 Party summary arrays */
    for (i = 0; i < PARTY_SIZE; i++)
    {
        struct Pokemon *mon = &gEnemyParty[i];
        u16 species = GetMonData(mon, MON_DATA_SPECIES, NULL);
        if (species == SPECIES_NONE || GetMonData(mon, MON_DATA_IS_EGG, NULL))
        {
            gP2StateBuffer.p2PartyMaxHP[i] = 0;
            gP2StateBuffer.p2PartySpeciesFull[i] = 0;
            gP2StateBuffer.p2PartyHP[i] = 0;
        }
        else
        {
            u16 natSpecies = P2Bridge_NationalSpecies(species);
            u16 maxHP = GetMonData(mon, MON_DATA_MAX_HP, NULL);
            gP2StateBuffer.p2PartyMaxHP[i] = (u8)(maxHP > 0xFF ? 0xFF : maxHP);
            gP2StateBuffer.p2PartySpeciesFull[i] = natSpecies;
            gP2StateBuffer.p2PartyHP[i] = GetMonData(mon, MON_DATA_HP, NULL);
        }
    }

    /* Active facing P1 Mon */
    gP2StateBuffer.p1MonSpecies = (u8)(p1Species & 0xFF);
    gP2StateBuffer.p1MonSpeciesFull = p1Species;
    gP2StateBuffer.p1MonCurrentHP = p1Mon->hp;
    gP2StateBuffer.p1MonMaxHP = p1Mon->maxHP;
    P2Bridge_GetStatusString(p1Mon->status1, gP2StateBuffer.p1StatusCond,
                             sizeof(gP2StateBuffer.p1StatusCond));

    gP2StateBuffer.p1Level = (u8)GetMonData(p1PartyMon, MON_DATA_LEVEL, NULL);
    gP2StateBuffer.p2Level = (u8)GetMonData(p2PartyMon, MON_DATA_LEVEL, NULL);
    gP2StateBuffer.p1Gender = GetGenderFromSpeciesAndPersonality(
        p1InternalSpecies, GetMonData(p1PartyMon, MON_DATA_PERSONALITY, NULL));
    gP2StateBuffer.p2Gender = GetGenderFromSpeciesAndPersonality(
        p2InternalSpecies, GetMonData(p2PartyMon, MON_DATA_PERSONALITY, NULL));

    /* Turn counter: hook fires at start of P2 decision, so display turn = +1. */
    gP2StateBuffer.turnCount = gBattleResults.battleTurnCounter + 1;

    /* P1 Party alive count (human side; per-slot data is never transmitted). */
    gP2StateBuffer.p1PartyAlive = 0;
    for (i = 0; i < PARTY_SIZE; i++)
    {
        if (GetMonData(&gPlayerParty[i], MON_DATA_SPECIES, NULL) != SPECIES_NONE
            && GetMonData(&gPlayerParty[i], MON_DATA_HP, NULL) > 0)
        {
            gP2StateBuffer.p1PartyAlive++;
        }
    }

    /* Opponent trainer live bag */
    if ((gBattleTypeFlags & BATTLE_TYPE_TRAINER) && gBattleResources->battleHistory != NULL)
    {
        for (i = 0; i < MAX_TRAINER_ITEMS; i++)
            gP2StateBuffer.availableItems[i] = gBattleResources->battleHistory->trainerItems[i];
    }
    else
    {
        for (i = 0; i < MAX_TRAINER_ITEMS; i++)
            gP2StateBuffer.availableItems[i] = ITEM_NONE;
    }

    /* Double battle partner blocks */
    if (gBattleTypeFlags & BATTLE_TYPE_DOUBLE)
    {
        u8 p2Partner = BATTLE_PARTNER(battlerId);
        u8 p1Partner = BATTLE_PARTNER(p1Battler);
        struct BattlePokemon *p2Mon2 = &gBattleMons[p2Partner];
        struct BattlePokemon *p1Mon2 = &gBattleMons[p1Partner];
        struct Pokemon *p2Party2 = &gEnemyParty[gBattlerPartyIndexes[p2Partner]];
        struct Pokemon *p1Party2 = &gPlayerParty[gBattlerPartyIndexes[p1Partner]];
        u16 p2IntSp2 = GetMonData(p2Party2, MON_DATA_SPECIES, NULL);
        u16 p1IntSp2 = GetMonData(p1Party2, MON_DATA_SPECIES, NULL);

        gP2StateBuffer.isDoubleBattle = 1;
        gP2StateBuffer.p1BattlerId = p1Battler;
        gP2StateBuffer.p1BattlerId2 = p1Partner;

        if (!(gAbsentBattlerFlags & gBitTable[p2Partner]) && p2IntSp2 != SPECIES_NONE)
        {
            gP2StateBuffer.p2MonIndex2 = gBattlerPartyIndexes[p2Partner];
            P2Bridge_GetStatusString(p2Mon2->status1, gP2StateBuffer.p2StatusCond2,
                                     sizeof(gP2StateBuffer.p2StatusCond2));
            gP2StateBuffer.p2MonSpecies2 = P2Bridge_NationalSpecies(p2IntSp2);
            gP2StateBuffer.p2MonCurrentHP2 = p2Mon2->hp;
            gP2StateBuffer.p2MonMaxHP2 = p2Mon2->maxHP;
            for (i = 0; i < MAX_MON_MOVES; i++)
            {
                gP2StateBuffer.p2Moves2[i] = p2Mon2->moves[i];
                gP2StateBuffer.p2PP2[i] = p2Mon2->pp[i];
            }
            gP2StateBuffer.p2Level2 = (u8)GetMonData(p2Party2, MON_DATA_LEVEL, NULL);
            gP2StateBuffer.p2Gender2 = GetGenderFromSpeciesAndPersonality(
                p2IntSp2, GetMonData(p2Party2, MON_DATA_PERSONALITY, NULL));
        }
        else
        {
            gP2StateBuffer.p2MonIndex2 = P2_TARGET_AUTO;
            P2Bridge_CopyStr(gP2StateBuffer.p2StatusCond2, "NONE", sizeof(gP2StateBuffer.p2StatusCond2));
            gP2StateBuffer.p2MonSpecies2 = 0;
            gP2StateBuffer.p2MonCurrentHP2 = 0;
            gP2StateBuffer.p2MonMaxHP2 = 0;
            for (i = 0; i < MAX_MON_MOVES; i++)
            {
                gP2StateBuffer.p2Moves2[i] = MOVE_NONE;
                gP2StateBuffer.p2PP2[i] = 0;
            }
            gP2StateBuffer.p2Level2 = 0;
            gP2StateBuffer.p2Gender2 = MON_GENDERLESS;
        }

        if (!(gAbsentBattlerFlags & gBitTable[p1Partner]) && p1IntSp2 != SPECIES_NONE)
        {
            gP2StateBuffer.p1MonSpecies2 = P2Bridge_NationalSpecies(p1IntSp2);
            gP2StateBuffer.p1MonCurrentHP2 = p1Mon2->hp;
            gP2StateBuffer.p1MonMaxHP2 = p1Mon2->maxHP;
            P2Bridge_GetStatusString(p1Mon2->status1, gP2StateBuffer.p1StatusCond2,
                                     sizeof(gP2StateBuffer.p1StatusCond2));
            gP2StateBuffer.p1Level2 = (u8)GetMonData(p1Party2, MON_DATA_LEVEL, NULL);
            gP2StateBuffer.p1Gender2 = GetGenderFromSpeciesAndPersonality(
                p1IntSp2, GetMonData(p1Party2, MON_DATA_PERSONALITY, NULL));
        }
        else
        {
            gP2StateBuffer.p1MonSpecies2 = 0;
            gP2StateBuffer.p1MonCurrentHP2 = 0;
            gP2StateBuffer.p1MonMaxHP2 = 0;
            P2Bridge_CopyStr(gP2StateBuffer.p1StatusCond2, "NONE", sizeof(gP2StateBuffer.p1StatusCond2));
            gP2StateBuffer.p1Level2 = 0;
            gP2StateBuffer.p1Gender2 = MON_GENDERLESS;
        }
    }
    else
    {
        P2Bridge_ClearDoublesState();
    }

    /* Full 6-slot P2 party inspection table */
    P2Bridge_FillPartyData();
}

bool8 P2Bridge_IsWaitingForInput(void)
{
    return gP2WaitingForInput != 0;
}

void P2Bridge_ClearWaiting(void)
{
    gP2WaitingForInput = 0;
}

/* Classify a trainer-bag item into the AI's item-type enum (mirrors GetAI_ItemType). */
static u8 P2Bridge_ItemActionType(u16 item)
{
    const u8 *effect;

    if (item == ITEM_FULL_RESTORE)
        return AI_ITEM_FULL_RESTORE;

    if (!ITEM_HAS_EFFECT(item))
        return AI_ITEM_X_STAT;

    effect = gItemEffectTable[item - ITEM_POTION];
    if (effect == NULL)
        return AI_ITEM_X_STAT;

    if (effect[4] & ITEM4_HEAL_HP)
        return AI_ITEM_HEAL_HP;
    if (effect[3] & ITEM3_STATUS_ALL)
        return AI_ITEM_CURE_CONDITION;
    if ((effect[0] & (ITEM0_DIRE_HIT | ITEM0_X_ATTACK))
        || effect[1] != 0
        || effect[2] != 0)
        return AI_ITEM_X_STAT;
    if (effect[3] & ITEM3_GUARD_SPEC)
        return AI_ITEM_GUARD_SPEC;

    return AI_ITEM_X_STAT;
}

/* Validate whether a bench party slot is a legal target for the chosen item. */
static bool8 P2Bridge_ValidateBenchTarget(u16 item, u8 targetPartyIndex)
{
    struct Pokemon *mon;
    const u8 *effect;
    u16 curHP;
    u16 maxHP;
    u32 status;

    if (targetPartyIndex >= PARTY_SIZE)
        return FALSE;

    mon = &gEnemyParty[targetPartyIndex];
    if (GetMonData(mon, MON_DATA_SPECIES, NULL) == SPECIES_NONE
        || GetMonData(mon, MON_DATA_IS_EGG, NULL))
        return FALSE;

    curHP = GetMonData(mon, MON_DATA_HP, NULL);
    maxHP = GetMonData(mon, MON_DATA_MAX_HP, NULL);
    status = GetMonData(mon, MON_DATA_STATUS, NULL);

    if (!ITEM_HAS_EFFECT(item))
        return FALSE;
    effect = gItemEffectTable[item - ITEM_POTION];
    if (effect == NULL)
        return FALSE;

    /* Revive items require a fainted mon (0 HP). */
    if (effect[4] & ITEM4_REVIVE)
        return (curHP == 0);

    /* Non-revive bench items require a living mon. */
    if (curHP == 0)
        return FALSE;

    if (item == ITEM_FULL_RESTORE)
        return (curHP < maxHP || status != 0);
    if (effect[4] & ITEM4_HEAL_HP)
        return (curHP < maxHP);
    if (effect[3] & ITEM3_STATUS_ALL)
        return (status != 0);
    if (effect[4] & (ITEM4_HEAL_PP_ONE | ITEM4_HEAL_PP_ALL))
        return TRUE;

    return FALSE;
}

/*
 * Use a bag item on the active battler (targetPartyIndex == 0xFF or equals the
 * active mon's party slot) or on a validated bench party member.
 *
 * Reclassifying targetPartyIndex == gBattlerPartyIndexes[battlerId] back to
 * P2_TARGET_AUTO (0xFF) prevents the Full Restore active-mon HP desync bug
 * where the item script would heal gEnemyParty[slot] instead of gBattleMons.
 */
bool8 P2Bridge_UseItem(u8 battlerId, u8 slotIndex, u8 targetPartyIndex, u16 expectedItemId)
{
    u16 item;
    u8 activeSlot;

    if (!(gBattleTypeFlags & BATTLE_TYPE_TRAINER)
        || gBattleResources->battleHistory == NULL
        || slotIndex >= MAX_TRAINER_ITEMS)
        return FALSE;

    item = gBattleResources->battleHistory->trainerItems[slotIndex];
    if (item == ITEM_NONE)
        return FALSE;

    if (expectedItemId != ITEM_NONE && item != expectedItemId)
        return FALSE;

    activeSlot = gBattlerPartyIndexes[battlerId];
    if (targetPartyIndex == activeSlot)
        targetPartyIndex = P2_TARGET_AUTO;

    if (targetPartyIndex != P2_TARGET_AUTO)
    {
        if (!P2Bridge_ValidateBenchTarget(item, targetPartyIndex))
            return FALSE;
        gP2StateBuffer.itemTargetSlot = targetPartyIndex;
    }
    else
    {
        gP2StateBuffer.itemTargetSlot = P2_TARGET_AUTO;
    }

    *(gBattleStruct->chosenItem + (battlerId / 2) * 2) = item;
    *(gBattleStruct->AI_itemType + battlerId / 2) = P2Bridge_ItemActionType(item);
    *(gBattleStruct->AI_itemFlags + battlerId / 2) = 0;
    gBattleResources->battleHistory->trainerItems[slotIndex] = ITEM_NONE;

    return TRUE;
}

u8 P2Bridge_ConsumeItemTargetSlot(void)
{
    u8 slot = gP2StateBuffer.itemTargetSlot;
    gP2StateBuffer.itemTargetSlot = P2_TARGET_AUTO;
    return slot;
}

bool8 P2Bridge_IsForfeitPending(void)
{
    return sP2ForfeitPending;
}

/*
 * Player 2 forfeits the battle cleanly via gBattleOutcome = B_OUTCOME_WON.
 * Never zeroes gEnemyParty HP (which caused forced-switch faint loops).
 */
void P2Bridge_Forfeit(void)
{
    if (!gP2StateBuffer.battleEnded)
    {
        BattleStringExpandPlaceholdersToDisplayedString(
            (const u8 *)"Player 2 has forfeited the battle!");
        gP2StateBuffer.battleEnded = TRUE;
    }

    gBattleOutcome = B_OUTCOME_WON;
    sP2ForfeitPending = TRUE;
}
