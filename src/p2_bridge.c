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
static EWRAM_DATA bool8 sP2ForfeitPending = 0;

void P2Bridge_Init(void)
{
    gP2WaitingForInput = 0;
    gP2ModeEnabled = 1;
    gP2ActionBuffer.actionType = 0;
    gP2ActionBuffer.actionIndex = 0;
    gP2StateBuffer.battleEnded = 0;
    sP2ForfeitPending = FALSE;
    /* The state's published turnCount only refreshes at P2's decision point
     * (P2Bridge_UpdateState), so it would otherwise carry the previous
     * battle's stale value through the intro. Zero it here so the browser
     * sees turnCount=0 during intro lines and logs "--- Turn 1 ---" on the
     * first real message of the new battle. */
    gP2StateBuffer.turnCount = 0;
    /* The engine never zeroes gBattleResults between battles, so the turn
     * counter keeps counting across them. Reset it here (called from
     * SetControllerToOpponent, once per battle start) so the browser log
     * restarts at Turn 1 for every new battle. */
    gBattleResults.battleTurnCounter = 0;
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

/* GBA font (charmap.txt) -> ASCII for the printable battle-text range.
 * Verified in this build's charmap: 0x00 space, 0xA1-0xAA '0'-'9',
 * 0xAB '!' 0xAC '?' 0xAD '.' 0xAE '-' 0xB4 '\'' 0xB8 ',' 0xB9 '-' 0xBA '/'
 * 0xBB-0xD4 'A'-'Z' 0xD5-0xEE 'a'-'z' 0xF0 ':' 0x2D '&' 0x2E '+' 0x35 '='
 * 0x36 ';' 0x5B '%' 0x5C '(' 0x5D ')' 0x85 '<' 0x86 '>'.
 * Everything else (control codes, accented glyphs) degrades to a space so
 * the browser log never receives raw GBA encoding. */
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

static bool8 P2Bridge_StartsWith(const u8 *s, const u8 *prefix)
{
    u32 i;
    for (i = 0; prefix[i] != '\0'; i++)
    {
        if (s[i] != prefix[i])
            return FALSE;
    }
    return TRUE;
}

static bool8 P2Bridge_Contains(const u8 *s, const u8 *needle)
{
    u32 i;
    u32 j;
    for (i = 0; s[i] != '\0'; i++)
    {
        for (j = 0; needle[j] != '\0' && s[i + j] == needle[j]; j++)
            ;
        if (needle[j] == '\0')
            return TRUE;
    }
    return FALSE;
}

/* Called after every battle string is expanded for display (hooked into
 * BattleStringExpandPlaceholdersToDisplayedString). Reads ONLY the fully
 * expanded gDisplayedStringBattle (NEVER the raw gBattleTextBuff templates),
 * converts the GBA font encoding to plain ASCII, filters out everything P2
 * must not see, and bumps msgSequenceId ONLY when the text changed so the
 * browser can dedupe by sequence.
 *
 * The following strings are NEVER streamed to P2:
 *  - every string from non-trainer battles (wild battles, links, the
 *    post-battle overworld) - only real trainer battles are shown,
 *  - the "What will X do?" action-selection prompt (Player 1 UI text),
 *  - everything after the battle-end latch trips: EXP gains, level-ups,
 *    learned moves, prize money and the trainer's post-battle dialogue
 *    would reveal the opponent's team progression, so after the final
 *    "Player defeated/lost ..." line the bridge goes dark. */
void P2Bridge_CaptureMessage(void)
{
    u32 j;
    const u8 *src = gDisplayedStringBattle;
    u8 ascii[129];
    bool8 changed = FALSE;

    /* Wild battles, link battles, the overworld etc. are never streamed. */
    if (!(gBattleTypeFlags & BATTLE_TYPE_TRAINER))
        return;

    /* Battle-end latch. Reset by P2Bridge_Init at the next battle start
     * (the browser sees the 1->0 edge and clears the log for the new fight). */
    if (gP2StateBuffer.battleEnded)
        return;

    /* NOTE: in this build's charmap, space is 0x00 - so the string can only
     * be terminated by 0xFF (EOS), never 0x00. */
    for (j = 0; j < 127 && src[j] != 0xFF; j++)
    {
        ascii[j] = P2Bridge_GbaToAscii(src[j]);
    }
    ascii[j] = '\0';

    /* P1's action-selection prompt is not for P2's eyes. */
    if (P2Bridge_StartsWith(ascii, "What will "))
        return;

    /* P2-hidden reward strings (belt and suspenders - the latch above
     * normally trips before these render, e.g. for link-battle variants). */
    if (P2Bridge_Contains(ascii, "EXP. Points!")
        || P2Bridge_Contains(ascii, "grew to LV.")
        || P2Bridge_Contains(ascii, " learned ")
        || P2Bridge_Contains(ascii, "for winning!"))
        return;

    /* End-of-battle detection: still log this final line, then latch shut. */
    if (P2Bridge_StartsWith(ascii, "Player defeated ")
        || P2Bridge_StartsWith(ascii, "Player lost against "))
        gP2StateBuffer.battleEnded = TRUE;

    for (j = 0; ascii[j] != '\0'; j++)
    {
        if (gP2StateBuffer.lastMessage[j] != ascii[j])
            changed = TRUE;
        gP2StateBuffer.lastMessage[j] = ascii[j];
    }
    if (gP2StateBuffer.lastMessage[j] != '\0')
        changed = TRUE;
    gP2StateBuffer.lastMessage[j] = '\0';

    if (changed && gP2StateBuffer.msgSequenceId < 0xFFFF)
        gP2StateBuffer.msgSequenceId++;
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

    /* Party mon indexes (gBattlerPartyIndexes maps battler -> party slot).
     * Odd battler ids are the opponent side (enemy party). */
    p2PartyMon = (battlerId & 1) ? &gEnemyParty[gBattlerPartyIndexes[battlerId]]
                                 : &gPlayerParty[gBattlerPartyIndexes[battlerId]];
    p1PartyMon = (p1Battler & 1) ? &gEnemyParty[gBattlerPartyIndexes[p1Battler]]
                                 : &gPlayerParty[gBattlerPartyIndexes[p1Battler]];

    /* Species via GetMonData: gBattleMons[].species is not guaranteed to be
     * the visible species id, but party data always is. Convert to national.
     * The internal species is kept for gender derivation. */
    p2InternalSpecies = GetMonData(p2PartyMon, MON_DATA_SPECIES, NULL);
    p1InternalSpecies = GetMonData(p1PartyMon, MON_DATA_SPECIES, NULL);
    p2Species = P2Bridge_NationalSpecies(p2InternalSpecies);
    p1Species = P2Bridge_NationalSpecies(p1InternalSpecies);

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

    /* Levels / genders from party data (gender derived from personality) */
    gP2StateBuffer.p1Level = (u8)GetMonData(p1PartyMon, MON_DATA_LEVEL, NULL);
    gP2StateBuffer.p2Level = (u8)GetMonData(p2PartyMon, MON_DATA_LEVEL, NULL);
    gP2StateBuffer.p1Gender = GetGenderFromSpeciesAndPersonality(p1InternalSpecies,
        GetMonData(p1PartyMon, MON_DATA_PERSONALITY, NULL));
    gP2StateBuffer.p2Gender = GetGenderFromSpeciesAndPersonality(p2InternalSpecies,
        GetMonData(p2PartyMon, MON_DATA_PERSONALITY, NULL));

    /* Turn counter: the game's own per-turn counter (incremented once per turn).
 * The hook fires at the START of P2's decision, so display turn = counter + 1. */
    gP2StateBuffer.turnCount = gBattleResults.battleTurnCounter + 1;

    /* Last battle message: normally captured at render time via
     * P2Bridge_CaptureMessage (hooked into the string expander). Re-capture
     * here at the decision point so late polling still sees the most recent
     * text; the sequence only advances when the text actually changed. */
    P2Bridge_CaptureMessage();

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

    /* Opponent trainer bag: the live consumed inventory (battleHistory's
     * compacted trainerItems list, ITEM_NONE = empty slot) so the browser's
     * bag panel always reflects what the engine still holds. */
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
}

bool8 P2Bridge_IsWaitingForInput(void)
{
    return gP2WaitingForInput != 0;
}

void P2Bridge_ClearWaiting(void)
{
    gP2WaitingForInput = 0;
}

/* Classify a trainer-bag item into the AI's item-type enum (mirrors
 * GetAI_ItemType). The engine picks the opponent's item-use battle script
 * from gBattlescriptsForUsingItem[AI_itemType] (index 1..5; AI_ITEM_NOT_RECOGNIZABLE
 * has no script entry), so anything unrecognized degrades to an X item. */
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

/* Use a bag item on the given battler. Mirrors the AI's item flow exactly
 * (battle_ai_switch_items.c): the choice is announced via chosenItem (the
 * engine fetches it back through the CONTROLLER_OPENBAG round trip),
 * AI_itemType/AI_itemFlags select the run script, and the slot is consumed
 * from the live list so the exported bag stays honest. Returns FALSE when
 * the request cannot be honoured (caller then falls back to a move). */
bool8 P2Bridge_UseItem(u8 battlerId, u8 slotIndex)
{
    u16 item;

    if (!(gBattleTypeFlags & BATTLE_TYPE_TRAINER)
        || gBattleResources->battleHistory == NULL
        || slotIndex >= MAX_TRAINER_ITEMS)
        return FALSE;

    item = gBattleResources->battleHistory->trainerItems[slotIndex];
    if (item == ITEM_NONE)
        return FALSE;

    *(gBattleStruct->chosenItem + (battlerId / 2) * 2) = item;
    *(gBattleStruct->AI_itemType + battlerId / 2) = P2Bridge_ItemActionType(item);
    *(gBattleStruct->AI_itemFlags + battlerId / 2) = 0;
    gBattleResources->battleHistory->trainerItems[slotIndex] = ITEM_NONE;

    return TRUE;
}

bool8 P2Bridge_IsForfeitPending(void)
{
    return sP2ForfeitPending;
}

/* Player 2 forfeits the battle. The "Player 2 has forfeited the battle!" line
 * (same wording as the in-game STRINGID_P2_FORFEITED text) is routed through
 * the string expander so the capture hook (which runs while the latch is
 * still clear) streams it into P2's browser log, then the battle-end latch
 * trips. The later in-game print of the same line runs inside the win script
 * while the latch is already dark, so the seq-gated capture never logs it a
 * second time.
 *
 * P1 wins on the engine's own machinery: we set gBattleOutcome = B_OUTCOME_WON
 * directly. The turn loop (RunTurnActionsFunctions/BattleTurnPassed) sees a
 * non-zero outcome and routes to sEndTurnFuncsTable[WON] = HandleEndTurn_BattleWon,
 * which plays P1's normal victory (win flag included) and returns to the
 * overworld.
 *
 * A direct assignment is safe despite checkteamslost's |= semantics: it only
 * ORs in B_OUTCOME_LOST when the PLAYER's team totals 0 HP - which cannot
 * happen while the game is still prompting for P2's action, because a
 * player-team wipe would already have ended the battle. checkteamslost's
 * |= B_OUTCOME_WON (1) is idempotent against our value.
 *
 * NOTE: an earlier revision tried zeroing the enemy party's stored HP so
 * checkteamslost would see a 0-HP team - that broke forced-switch handling:
 * the fainted active mon's party entry was 0, the engine's forced switch
 * chose it again, and it instantly re-fainted, looping the switch/faint
 * chain forever. Never touch party HP for the forfeit. */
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
