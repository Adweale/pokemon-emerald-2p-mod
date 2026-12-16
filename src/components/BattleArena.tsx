import React, { useEffect, useState } from 'react';
import {
  BattleStatePayload,
  STATUS_META,
  getGenderSymbol,
  getSpeciesName,
  getSpriteUrl,
} from '../lib/battleData';

interface PokemonSpriteProps {
  speciesId: number;
  back?: boolean;
  className?: string;
}

export function PokemonSprite({ speciesId, back = false, className = '' }: PokemonSpriteProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [speciesId, back]);

  if (!speciesId) return null;
  const name = getSpeciesName(speciesId);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center rounded-xl border border-slate-900/20 bg-slate-900/80 px-3 py-2 text-center text-white shadow-sm ${className}`}
        aria-label={name}
      >
        <span className="font-display text-xs font-bold tracking-tight">{name}</span>
        <span className="font-mono-num text-[10px] text-emerald-300">#{speciesId}</span>
      </div>
    );
  }

  return (
    <img
      src={getSpriteUrl(speciesId, back)}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`pixelated select-none object-contain drop-shadow-[0_4px_6px_rgba(15,23,42,0.35)] ${className}`}
    />
  );
}

interface StatusCardProps {
  speciesId: number;
  level: number;
  gender: number;
  curHP: number;
  maxHP: number;
  status: string;
  showNumericHP: boolean;
  isDeciding?: boolean;
  sideLabel?: string;
  partyDots?: Array<{ alive: boolean; empty: boolean }>;
}

function StatusCard({
  speciesId,
  level,
  gender,
  curHP,
  maxHP,
  status,
  showNumericHP,
  isDeciding = false,
  sideLabel,
  partyDots,
}: StatusCardProps) {
  if (!speciesId) return null;
  const name = getSpeciesName(speciesId);
  const pct = maxHP > 0 ? Math.max(0, Math.min(100, Math.round((curHP / maxHP) * 100))) : 0;
  const genderInfo = getGenderSymbol(gender);
  const statusInfo = status && status !== 'NONE' ? STATUS_META[status] : null;
  const hpBarColor = pct > 50 ? 'bg-emerald-500' : pct > 20 ? 'bg-amber-500' : 'bg-rose-600';
  const hpStateLabel = curHP === 0 ? 'FAINTED' : pct > 50 ? 'OK' : pct > 20 ? 'LOW' : 'CRIT';

  return (
    <div
      className={`w-[232px] rounded-lg border bg-slate-50/95 px-3 py-2 text-slate-900 shadow-md transition-transform duration-150 ${
        isDeciding ? 'border-emerald-500 ring-2 ring-emerald-400/70' : 'border-slate-800/30'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-display text-[13px] font-bold tracking-tight text-slate-900">
            {name}
          </span>
          {genderInfo.symbol && (
            <span className={`text-xs font-bold ${genderInfo.colorClass}`} aria-hidden="true">
              {genderInfo.symbol}
            </span>
          )}
          {statusInfo && (
            <span
              className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] font-bold leading-none ${statusInfo.bg} ${statusInfo.text}`}
            >
              {statusInfo.label}
            </span>
          )}
        </div>
        <span className="font-mono-num shrink-0 text-[11px] font-semibold text-slate-600">
          Lv.{level}
        </span>
      </div>

      <div className="mt-1.5 flex items-center gap-2">
        <span className="font-mono-num text-[10px] font-bold text-slate-500">HP</span>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
          <div
            className={`h-full rounded-full transition-all duration-200 ${hpBarColor}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="font-mono-num w-8 text-right text-[10px] font-semibold text-slate-600">
          {pct}%
        </span>
      </div>

      <div className="mt-1 flex items-center justify-between text-[11px] text-slate-600">
        {showNumericHP ? (
          <span className="font-mono-num font-semibold text-slate-800">
            {curHP}/{maxHP} · {hpStateLabel}
          </span>
        ) : (
          <span className="font-mono-num text-slate-500">
            {sideLabel ? `${sideLabel} · ` : ''}
            {hpStateLabel}
          </span>
        )}

        {partyDots && (
          <div className="flex items-center gap-1" aria-label="Party remaining">
            {partyDots.map((dot, idx) => (
              <span
                key={idx}
                className={`h-2 w-2 rounded-full border ${
                  dot.empty
                    ? 'border-slate-300 bg-transparent'
                    : dot.alive
                      ? 'border-rose-700 bg-rose-500'
                      : 'border-slate-400 bg-slate-300'
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface BattleArenaProps {
  state: BattleStatePayload;
}

export function BattleArena({ state }: BattleArenaProps) {
  const isDouble = Boolean(state.isDoubleBattle);

  const p1Dots = Array.from({ length: 6 }, (_, i) => ({
    empty: i >= Math.max(state.p1PartyAlive, 3),
    alive: i < state.p1PartyAlive,
  }));

  const p2Dots = state.partyData.map((m) => ({
    empty: !m.species,
    alive: m.species > 0 && m.curHP > 0,
  }));

  return (
    <div className="relative h-[320px] w-full overflow-hidden rounded-xl border border-slate-700/80 bg-gradient-to-b from-sky-200 via-emerald-100 to-emerald-200 shadow-inner select-none">
      {/* Subtle Emerald horizon banding */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[56%] bg-gradient-to-b from-emerald-300/60 to-emerald-500/45"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-[44%] h-px bg-emerald-700/20"
        aria-hidden="true"
      />

      {/* Top HUD cards — in doubles both pairs stack cleanly at the top edge clear of platforms/sprites */}
      <div className="relative z-20 flex items-start justify-between p-3">
        <div className="flex flex-col gap-2">
          <StatusCard
            speciesId={state.p1MonSpecies}
            level={state.p1Level}
            gender={state.p1Gender}
            curHP={state.p1MonCurrentHP}
            maxHP={state.p1MonMaxHP}
            status={state.p1StatusCond}
            showNumericHP={false}
            isDeciding={isDouble && Boolean(state.waiting)}
            sideLabel={isDouble ? (state.p1BattlerId === 0 ? 'P1 Left' : 'P1 Right') : 'Player 1'}
            partyDots={p1Dots}
          />
          {isDouble && state.p1MonSpecies2 > 0 && (
            <StatusCard
              speciesId={state.p1MonSpecies2}
              level={state.p1Level2}
              gender={state.p1Gender2}
              curHP={state.p1MonCurrentHP2}
              maxHP={state.p1MonMaxHP2}
              status={state.p1StatusCond2}
              showNumericHP={false}
              sideLabel={state.p1BattlerId2 === 0 ? 'P1 Left' : 'P1 Right'}
            />
          )}
        </div>

        <div className="flex flex-col items-end gap-2">
          {isDouble ? (
            <>
              <StatusCard
                speciesId={state.p2MonSpecies}
                level={state.p2Level}
                gender={state.p2Gender}
                curHP={state.p2MonCurrentHP}
                maxHP={state.p2MonMaxHP}
                status={state.p2StatusCond}
                showNumericHP={true}
                isDeciding={Boolean(state.waiting)}
                partyDots={p2Dots}
              />
              {state.p2MonSpecies2 > 0 && (
                <StatusCard
                  speciesId={state.p2MonSpecies2}
                  level={state.p2Level2}
                  gender={state.p2Gender2}
                  curHP={state.p2MonCurrentHP2}
                  maxHP={state.p2MonMaxHP2}
                  status={state.p2StatusCond2}
                  showNumericHP={true}
                />
              )}
            </>
          ) : null}
        </div>
      </div>

      {/* Singles P2 status card sits cleanly bottom-right */}
      {!isDouble && (
        <div className="absolute right-3 bottom-3 z-20">
          <StatusCard
            speciesId={state.p2MonSpecies}
            level={state.p2Level}
            gender={state.p2Gender}
            curHP={state.p2MonCurrentHP}
            maxHP={state.p2MonMaxHP}
            status={state.p2StatusCond}
            showNumericHP={true}
            isDeciding={Boolean(state.waiting)}
            partyDots={p2Dots}
          />
        </div>
      )}

      {/* P1 (Opposing) Platforms & Front Sprites */}
      <div
        className={`absolute z-10 flex flex-col items-center ${
          isDouble ? 'top-[132px] right-[18%]' : 'top-[52px] right-[14%]'
        }`}
      >
        <PokemonSprite speciesId={state.p1MonSpecies} className="z-10 -mb-6 h-24 w-24" />
        <img
          src="/assets/bases/p1-base.png"
          alt=""
          aria-hidden="true"
          className="pixelated h-11 w-40 object-contain opacity-95"
        />
      </div>

      {isDouble && state.p1MonSpecies2 > 0 && (
        <div className="absolute top-[148px] right-[38%] z-10 flex flex-col items-center">
          <PokemonSprite speciesId={state.p1MonSpecies2} className="z-10 -mb-6 h-20 w-20" />
          <img
            src="/assets/bases/p1-base.png"
            alt=""
            aria-hidden="true"
            className="pixelated h-10 w-36 object-contain opacity-90"
          />
        </div>
      )}

      {/* P2 (Your Team) Platforms & Back Sprites */}
      <div
        className={`absolute bottom-2 z-10 flex flex-col items-center ${
          isDouble ? 'left-[10%]' : 'left-[12%]'
        }`}
      >
        <PokemonSprite speciesId={state.p2MonSpecies} back className="z-10 -mb-7 h-28 w-28" />
        <img
          src="/assets/bases/p2-base.png"
          alt=""
          aria-hidden="true"
          className="pixelated h-12 w-48 object-contain opacity-95"
        />
      </div>

      {isDouble && state.p2MonSpecies2 > 0 && (
        <div className="absolute bottom-4 left-[36%] z-10 flex flex-col items-center">
          <PokemonSprite speciesId={state.p2MonSpecies2} back className="z-10 -mb-6 h-24 w-24" />
          <img
            src="/assets/bases/p2-base.png"
            alt=""
            aria-hidden="true"
            className="pixelated h-11 w-44 object-contain opacity-90"
          />
        </div>
      )}
    </div>
  );
}
