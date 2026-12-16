import React from 'react';
import { X } from 'lucide-react';
import {
  BattleStatePayload,
  GEN3_TYPES,
  ITEMS_DB,
  PartyMemberState,
  STATUS_META,
  getGenderSymbol,
  getItemName,
  getMoveCategory,
  getMoveName,
  getSpeciesName,
  isItemTargetValid,
} from '../lib/battleData';
import { PokemonSprite } from './BattleArena';

interface MoveTargetModalProps {
  open: boolean;
  moveName: string;
  state: BattleStatePayload;
  onSelect: (targetBattlerId: number) => void;
  onClose: () => void;
}

export function MoveTargetModal({
  open,
  moveName,
  state,
  onSelect,
  onClose,
}: MoveTargetModalProps) {
  if (!open) return null;

  const targets = [
    {
      battlerId: state.p1BattlerId,
      label: state.p1BattlerId === 0 ? 'Player 1 · Left' : 'Player 1 · Right',
      species: state.p1MonSpecies,
      level: state.p1Level,
      curHP: state.p1MonCurrentHP,
      maxHP: state.p1MonMaxHP,
      status: state.p1StatusCond,
    },
    {
      battlerId: state.p1BattlerId2,
      label: state.p1BattlerId2 === 0 ? 'Player 1 · Left' : 'Player 1 · Right',
      species: state.p1MonSpecies2,
      level: state.p1Level2,
      curHP: state.p1MonCurrentHP2,
      maxHP: state.p1MonMaxHP2,
      status: state.p1StatusCond2,
    },
  ].filter((t) => t.species > 0 && t.curHP > 0 && t.battlerId <= 3);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Choose move target"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-100">
              Choose Target for {moveName}
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Your target ID is written directly to RAM (`moveTarget`) and mirrored in the battle log.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
            aria-label="Cancel target selection"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid gap-2.5">
          {targets.map((t) => {
            const pct = t.maxHP > 0 ? Math.round((t.curHP / t.maxHP) * 100) : 0;
            return (
              <button
                key={t.battlerId}
                type="button"
                onClick={() => onSelect(t.battlerId)}
                className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-800/80 px-4 py-3 text-left transition-colors hover:border-emerald-500 hover:bg-slate-800"
              >
                <div className="flex items-center gap-3">
                  <PokemonSprite speciesId={t.species} className="h-11 w-11" />
                  <div>
                    <div className="font-display text-sm font-bold text-slate-100">
                      {getSpeciesName(t.species)}
                    </div>
                    <div className="font-mono-num text-xs text-slate-400">
                      {t.label} · Lv.{t.level} · Battler #{t.battlerId}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono-num text-xs font-semibold text-emerald-400">{pct}% HP</div>
                  {t.status !== 'NONE' && (
                    <span className="font-mono-num text-[10px] font-bold text-amber-300">
                      {t.status}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 transition-colors hover:bg-slate-800"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

interface ItemTargetModalProps {
  open: boolean;
  bagSlot: number;
  itemId: number;
  state: BattleStatePayload;
  onSelect: (bagSlot: number, itemId: number, targetPartyIndex: number) => void;
  onClose: () => void;
}

export function ItemTargetModal({
  open,
  bagSlot,
  itemId,
  state,
  onSelect,
  onClose,
}: ItemTargetModalProps) {
  if (!open || !itemId) return null;
  const itemMeta = ITEMS_DB[itemId];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Choose item target"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-100">
              Use {getItemName(itemId)}
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              {itemMeta?.description || 'Select a valid Pokemon from your party.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
            aria-label="Cancel item target"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid gap-2">
          {state.partyData.map((mon, slotIdx) => {
            if (!mon.species) return null;
            const isActive = slotIdx === state.p2MonIndex;
            const check = isItemTargetValid(itemId, mon);
            const statusInfo = mon.status !== 'NONE' ? STATUS_META[mon.status] : null;
            // Active mon MUST route as 0xFF so C heals gBattleMons (live battle copy)
            const wireTargetSlot = isActive ? 0xff : slotIdx;

            return (
              <button
                key={slotIdx}
                type="button"
                disabled={!check.valid}
                onClick={() => onSelect(bagSlot, itemId, wireTargetSlot)}
                className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                  check.valid
                    ? 'border-slate-700 bg-slate-800/80 hover:border-emerald-500 hover:bg-slate-800'
                    : 'cursor-not-allowed border-slate-800 bg-slate-900/60 opacity-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <PokemonSprite speciesId={mon.species} className="h-10 w-10" />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-bold text-slate-100">
                        {getSpeciesName(mon.species)}
                      </span>
                      <span className="font-mono-num text-xs text-slate-400">
                        {isActive ? 'Active (0xFF)' : `Bench #${slotIdx + 1}`}
                      </span>
                      {statusInfo && (
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] font-bold ${statusInfo.bg} ${statusInfo.text}`}
                        >
                          {statusInfo.label}
                        </span>
                      )}
                    </div>
                    <div className="font-mono-num text-xs text-slate-400">
                      HP {mon.curHP}/{mon.maxHP} · {check.reason}
                    </div>
                  </div>
                </div>
                <span className="font-mono-num text-xs font-semibold text-emerald-400">
                  {check.valid ? 'Apply' : 'Blocked'}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 transition-colors hover:bg-slate-800"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

interface PokemonInfoModalProps {
  member: PartyMemberState | null;
  slotIndex: number;
  onClose: () => void;
}

export function PokemonInfoModal({ member, slotIndex, onClose }: PokemonInfoModalProps) {
  if (!member || !member.species) return null;

  // Reorder internal pokeemerald stats [HP, Atk, Def, Spe, SpA, SpD] -> [HP, Atk, Def, SpA, SpD, Spe]
  const orderedStats = [
    { label: 'HP', value: member.stats[0] },
    { label: 'Attack', value: member.stats[1] },
    { label: 'Defense', value: member.stats[2] },
    { label: 'Sp. Atk', value: member.stats[4] },
    { label: 'Sp. Def', value: member.stats[5] },
    { label: 'Speed', value: member.stats[3] },
  ];
  const genderInfo = getGenderSymbol(member.gender);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Pokemon summary"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-3">
            <PokemonSprite speciesId={member.species} className="h-14 w-14" />
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-lg font-bold text-slate-100">
                  {getSpeciesName(member.species)}
                </h3>
                {genderInfo.symbol && (
                  <span className={`text-sm font-bold ${genderInfo.colorClass}`}>
                    {genderInfo.symbol}
                  </span>
                )}
              </div>
              <div className="font-mono-num text-xs text-slate-400">
                Party Slot #{slotIndex + 1} · Lv.{member.level} · HP {member.curHP}/{member.maxHP}
                {member.status !== 'NONE' ? ` · ${member.status}` : ''}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
            aria-label="Close summary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          {orderedStats.map((st) => (
            <div
              key={st.label}
              className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2"
            >
              <div className="text-[11px] text-slate-400">{st.label}</div>
              <div className="font-mono-num mt-0.5 text-base font-bold text-slate-100">
                {st.value}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4">
          <div className="text-xs font-semibold text-slate-300">Moveset</div>
          <div className="mt-2 divide-y divide-slate-800 rounded-lg border border-slate-800 bg-slate-950/40">
            {member.moves.map((moveId, idx) => {
              if (!moveId || moveId > 354) return null;
              const typeMeta = GEN3_TYPES[member.types[idx]] || GEN3_TYPES[0];
              const category = getMoveCategory(member.powers[idx], member.types[idx]);
              return (
                <div key={idx} className="flex items-center justify-between px-3 py-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-display font-semibold text-slate-100">
                      {getMoveName(moveId)}
                    </span>
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-white"
                      style={{ backgroundColor: typeMeta.color }}
                    >
                      {typeMeta.name}
                    </span>
                    <span className="text-slate-400">{category}</span>
                  </div>
                  <div className="font-mono-num flex items-center gap-3 text-slate-300">
                    <span>Pwr {member.powers[idx] || '—'}</span>
                    <span>Acc {member.accuracy[idx] || '—'}</span>
                    <span className="text-emerald-400">
                      PP {member.pp[idx]}/{member.ppMax[idx]}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

interface ForfeitModalProps {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ForfeitModal({ open, onConfirm, onCancel }: ForfeitModalProps) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Confirm forfeit"
    >
      <div className="w-full max-w-sm rounded-xl border border-rose-900/60 bg-slate-900 p-5 shadow-2xl">
        <h3 className="font-display text-base font-bold text-slate-100">Forfeit Battle?</h3>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">
          Player 1 will be awarded a clean trainer victory (`B_OUTCOME_WON`) without modifying party
          HP or causing forced-switch loops.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800"
          >
            Keep Fighting
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-500"
          >
            Confirm Forfeit
          </button>
        </div>
      </div>
    </div>
  );
}
