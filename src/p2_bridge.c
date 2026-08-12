#include "global.h"
#include "battle.h"
#include "battle_controllers.h"
#include "battle_setup.h"
#include "data.h"
#include "item.h"
#include "pokemon.h"
#include "p2_bridge.h"

#include "constants/items.h"
#include "constants/moves.h"
#include "constants/species.h"

/*
 * P2 Battle Bridge Source File
 * Shared RAM buffer definitions and state sync logic for mGBA bridge.
 *
 * NOTE (EWRAM NOLOAD): pokeemerald's linker script places the `ewram_data`
 * section with (NOLOAD), so EWRAM always boots zeroed and initializer values
 * are never applied at runtime. The "= 0" initializers are still REQUIRED:
 * without them agbcc emits COMMON symbols, which the linker places in IWRAM.
 * gP2ModeEnabled is enabled at runtime by the mGBA bridge (writes 1 on attach).
 */

EWRAM_DATA volatile u8 gP2WaitingForInput = 0;
EWRAM_DATA volatile u8 gP2ModeEnabled = 0;
EWRAM_DATA struct P2BattleState gP2StateBuffer = {0};
EWRAM_DATA struct P2ActionResponse gP2ActionBuffer = {0};

void P2Bridge_Init(void)
{
    gP2WaitingForInput = 0;
    gP2ModeEnabled = 1;
    gP2ActionBuffer.actionType = 0;
    gP2ActionBuffer.actionIndex = 0;
}

/* This build uses INTERNAL species IDs (e.g. SPECIES_TREECKO == 277), which are
 * indexes into gSpeciesInfo, NOT national dex numbers. Convert to the national
 * dex ID before publishing, so the browser can name/sprite them via PokeAPI.
 * NOTE: SpeciesToPokedexNum() returns HOENN dex numbers until the National Dex
 * is unlocked, so use SpeciesToNationalPokedexNum() explicitly. */
static u16 P2Bridge_NationalSpecies(u16 species)
{
    if (species == SPECIES_NONE || species == SPECIES_EGG || species >= NUM_SPECIES)
        return 0;
    return SpeciesToNationalPokedexNum(species);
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

    /* Party mon indexes (gBattlerPartyIndexes maps battler -> party slot).
     * Odd battler ids are the opponent side (enemy party). */
    p2PartyMon = (battlerId & 1) ? &gEnemyParty[gBattlerPartyIndexes[battlerId]]
                                 : &gPlayerParty[gBattlerPartyIndexes[battlerId]];
    p1PartyMon = (p1Battler & 1) ? &gEnemyParty[gBattlerPartyIndexes[p1Battler]]
                                 : &gPlayerParty[gBattlerPartyIndexes[p1Battler]];

    /* Species via GetMonData: gBattleMons[].species is not guaranteed to be
     * the visible species id, but party data always is. Convert to national. */
    p2Species = P2Bridge_NationalSpecies(GetMonData(p2PartyMon, MON_DATA_SPECIES, NULL));
    p1Species = P2Bridge_NationalSpecies(GetMonData(p1PartyMon, MON_DATA_SPECIES, NULL));

    /* Active P2 Mon */
    gP2StateBuffer.p2MonIndex = gBattlerPartyIndexes[battlerId];
    gP2StateBuffer.p2StatusCond = (u8)p2Mon->status1;
    gP2StateBuffer.p2MonSpecies = p2Species;
    gP2StateBuffer.p2MonCurrentHP = p2Mon->hp;
    gP2StateBuffer.p2MonMaxHP = p2Mon->maxHP;

    for (i = 0; i < MAX_MON_MOVES; i++)
    {
        gP2StateBuffer.p2Moves[i] = p2Mon->moves[i];
        gP2StateBuffer.p2PP[i] = p2Mon->pp[i];
    }

    /* P2 Party */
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

    /* Active P1 Mon */
    gP2StateBuffer.p1MonSpecies = (u8)(p1Species & 0xFF);
    gP2StateBuffer.p1MonSpeciesFull = p1Species;
    gP2StateBuffer.p1MonCurrentHP = p1Mon->hp;
    gP2StateBuffer.p1MonMaxHP = p1Mon->maxHP;
    gP2StateBuffer.p1StatusCond = (u8)p1Mon->status1;

    /* P1 Party alive count (human side; per-slot data is not transmitted) */
    gP2StateBuffer.p1PartyAlive = 0;
    for (i = 0; i < PARTY_SIZE; i++)
    {
        if (GetMonData(&gPlayerParty[i], MON_DATA_SPECIES, NULL) != SPECIES_NONE
            && GetMonData(&gPlayerParty[i], MON_DATA_HP, NULL) > 0)
        {
            gP2StateBuffer.p1PartyAlive++;
        }
    }
}

bool8 P2Bridge_IsWaitingForInput(void)
{
    return gP2WaitingForInput != 0;
}

void P2Bridge_ClearWaiting(void)
{
    gP2WaitingForInput = 0;
}
