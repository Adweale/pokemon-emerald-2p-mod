import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Code2,
  Flag,
  Info,
  Radio,
  RotateCcw,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { BattleArena, PokemonSprite } from './components/BattleArena';
import {
  ForfeitModal,
  ItemTargetModal,
  MoveTargetModal,
  PokemonInfoModal,
} from './components/BattleModals';
import {
  BattleStatePayload,
  GEN3_TYPES,
  ITEMS_DB,
  MOVES_DB,
  P2ActionPayload,
  STATUS_META,
  formatBattleLogLine,
  getItemName,
  getMoveCategory,
  getMoveName,
  getSpeciesName,
} from './lib/battleData';
import {
  SimulatorEngine,
  SimulatorScenario,
  createSimulator,
  resolveSimulatorAction,
} from './lib/battleSimulator';

interface LogEntry {
  id: number;
  kind: 'turn' | 'battle' | 'system';
  text: string;
}

const SCENARIO_TABS: Array<{ id: SimulatorScenario; label: string }> = [
  { id: 'singles', label: 'Singles' },
  { id: 'doubles', label: 'Doubles' },
  { id: 'forced_switch', label: 'Forced Switch' },
  { id: 'bag_status', label: 'Bag & Status' },
  { id: 'drop_drill', label: 'Drop Drill' },
];

function playTone(freq: number, durationMs: number, enabled: boolean, type: OscillatorType = 'triangle') {
  if (!enabled) return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000);
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, durationMs + 50);
  } catch {
    // Ignore audio context restrictions
  }
}

export default function App() {
  const [transportMode, setTransportMode] = useState<'simulator' | 'live'>('simulator');
  const [scenario, setScenario] = useState<SimulatorScenario>('singles');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showPacketInspector, setShowPacketInspector] = useState(false);

  const simEngineRef = useRef<SimulatorEngine | null>(null);
  const frameTimersRef = useRef<number[]>([]);
  const watchdogRef = useRef<number | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const lastSeenSeqRef = useRef<number>(-1);
  const lastLoggedTurnRef = useRef<number>(-1);
  const logIdRef = useRef<number>(1);
  const logBottomRef = useRef<HTMLDivElement | null>(null);

  const [battleState, setBattleState] = useState<BattleStatePayload>(() => {
    const { engine, initialState } = createSimulator('singles');
    simEngineRef.current = engine;
    lastSeenSeqRef.current = initialState.msgSequenceId;
    lastLoggedTurnRef.current = initialState.turnCount;
    return initialState;
  });
  const battleStateRef = useRef<BattleStatePayload>(battleState);

  const [waitingForInput, setWaitingForInput] = useState(true);
  const [bannerState, setBannerState] = useState<{
    tone: 'active' | 'sent' | 'waiting' | 'danger' | 'ended';
    text: string;
  }>({ tone: 'active', text: 'Your Turn — Select an Action' });

  const [wsStatus, setWsStatus] = useState<'disconnected' | 'waiting_mgba' | 'connected'>('disconnected');
  const [logEntries, setLogEntries] = useState<LogEntry[]>([
    { id: 0, kind: 'turn', text: 'Turn 1' },
    { id: 1, kind: 'battle', text: 'Leader Winona sent out Altaria!' },
  ]);

  const [openDrawer, setOpenDrawer] = useState<'none' | 'party' | 'bag'>('none');
  const [hoveredMoveSlot, setHoveredMoveSlot] = useState<number | null>(null);
  const [inspectSlot, setInspectSlot] = useState<number | null>(null);
  const [pendingItemTarget, setPendingItemTarget] = useState<{ slot: number; itemId: number } | null>(null);
  const [pendingMoveTargetSlot, setPendingMoveTargetSlot] = useState<number | null>(null);
  const [forfeitOpen, setForfeitOpen] = useState(false);
  const [lastWireAction, setLastWireAction] = useState<P2ActionPayload | null>(null);

  const clearTimers = useCallback(() => {
    for (const t of frameTimersRef.current) {
      window.clearTimeout(t);
    }
    frameTimersRef.current = [];
    if (watchdogRef.current !== null) {
      window.clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
  }, []);

  const pushLog = useCallback((kind: LogEntry['kind'], text: string) => {
    const nextId = ++logIdRef.current;
    setLogEntries((prev) => [...prev, { id: nextId, kind, text }]);
  }, []);

  useEffect(() => {
    logBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logEntries]);

  const applyIncomingState = useCallback(
    (data: BattleStatePayload) => {
      const prevState = battleStateRef.current;
      const isReplay = data.replayed === true;

      // Clear watchdog ONLY on fresh non-replayed state
      if (!isReplay && watchdogRef.current !== null) {
        window.clearTimeout(watchdogRef.current);
        watchdogRef.current = null;
      }

      // Battle lifecycle 1->0 edge clears log
      if (!isReplay && prevState && !data.battleEnded && prevState.battleEnded) {
        setLogEntries([]);
        lastLoggedTurnRef.current = 0;
        lastSeenSeqRef.current = -1;
      }

      // Reset resilience if msgSequenceId dropped (ROM reset / save state)
      if (!isReplay && data.msgSequenceId < lastSeenSeqRef.current) {
        lastSeenSeqRef.current = -1;
      }

      if (!isReplay && data.msgSequenceId !== lastSeenSeqRef.current && data.lastMessage.trim()) {
        if (data.turnCount > 0 && data.turnCount !== lastLoggedTurnRef.current) {
          lastLoggedTurnRef.current = data.turnCount;
          pushLog('turn', `Turn ${data.turnCount}`);
        }
        pushLog('battle', formatBattleLogLine(data.lastMessage, data));
        lastSeenSeqRef.current = data.msgSequenceId;
      }

      battleStateRef.current = data;
      setBattleState(data);

      if (data.battleEnded) {
        setWaitingForInput(false);
        setOpenDrawer('none');
        setBannerState({ tone: 'ended', text: 'Battle Ended — Click Reset to Play Again' });
        playTone(523, 180, soundEnabled);
        return;
      }

      if (!isReplay && data.waiting) {
        setWaitingForInput(true);
        if (data.forceSwitch) {
          setOpenDrawer('party');
          setBannerState({
            tone: 'danger',
            text: 'Your Pokemon Fainted — Choose a Replacement',
          });
        } else {
          setBannerState({
            tone: 'active',
            text: data.isDoubleBattle
              ? `Your Turn — Command ${getSpeciesName(data.p2MonSpecies)}`
              : 'Your Turn — Select an Action',
          });
        }
      } else if (isReplay) {
        setWaitingForInput(false);
        setBannerState({ tone: 'waiting', text: 'Syncing Live State from mGBA...' });
      } else {
        setWaitingForInput(false);
        setBannerState({ tone: 'waiting', text: 'Resolving Turn...' });
      }
    },
    [pushLog, soundEnabled]
  );

  const loadScenario = useCallback(
    (nextScenario: SimulatorScenario) => {
      clearTimers();
      setTransportMode('simulator');
      setScenario(nextScenario);
      const { engine, initialState } = createSimulator(nextScenario);
      simEngineRef.current = engine;
      lastSeenSeqRef.current = initialState.msgSequenceId;
      lastLoggedTurnRef.current = initialState.turnCount;
      battleStateRef.current = initialState;
      setBattleState(initialState);
      setWaitingForInput(Boolean(initialState.waiting));
      setOpenDrawer(initialState.forceSwitch ? 'party' : 'none');
      setInspectSlot(null);
      setPendingItemTarget(null);
      setPendingMoveTargetSlot(null);
      setForfeitOpen(false);
      setLastWireAction(null);

      const turnLogId = ++logIdRef.current;
      const introLogId = ++logIdRef.current;
      setLogEntries([
        { id: turnLogId, kind: 'turn', text: `Turn ${initialState.turnCount}` },
        { id: introLogId, kind: 'battle', text: formatBattleLogLine(initialState.lastMessage, initialState) },
      ]);

      setBannerState(
        initialState.forceSwitch
          ? { tone: 'danger', text: 'Your Pokemon Fainted — Choose a Replacement' }
          : {
              tone: 'active',
              text: initialState.isDoubleBattle
                ? `Your Turn — Command ${getSpeciesName(initialState.p2MonSpecies)}`
                : 'Your Turn — Select an Action',
            }
      );
    },
    [clearTimers]
  );

  // Live Relay WebSocket lifecycle
  useEffect(() => {
    if (transportMode !== 'live') {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setWsStatus('disconnected');
      return;
    }

    let cancelled = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (cancelled) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.hostname}:8080`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsStatus('waiting_mgba');
        setBannerState({ tone: 'waiting', text: 'Connected to Relay — Waiting for mGBA...' });
      };

      ws.onclose = () => {
        if (cancelled) return;
        setWsStatus('disconnected');
        reconnectTimer = window.setTimeout(connect, 3000);
      };

      ws.onerror = () => {};

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'actionApplied') {
            if (watchdogRef.current !== null) {
              window.clearTimeout(watchdogRef.current);
              watchdogRef.current = null;
            }
            pushLog('system', `RAM ACK received (actionSeq #${data.seq}).`);
            return;
          }
          if (data.type === 'status') {
            setWsStatus(data.mgbaConnected ? 'connected' : 'waiting_mgba');
            // Intentionally do NOT cancel pendingActionTimer on disconnect status!
            return;
          }
          if (data.type === 'state') {
            setWsStatus('connected');
            applyIncomingState(data as BattleStatePayload);
          }
        } catch {
          // Ignore malformed frame
        }
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [transportMode, applyIncomingState, pushLog]);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  const dispatchAction = useCallback(
    (payload: P2ActionPayload) => {
      if (!waitingForInput || battleState.battleEnded) return;

      if (transportMode === 'live') {
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
          setBannerState({
            tone: 'danger',
            text: 'Not connected to Live Relay (:8080) — Retry or switch to Offline Simulator',
          });
          return;
        }
      }

      const wasForceSwitch = Boolean(battleState.forceSwitch);
      setWaitingForInput(false);
      setOpenDrawer('none');
      setPendingItemTarget(null);
      setPendingMoveTargetSlot(null);
      setForfeitOpen(false);
      setLastWireAction(payload);
      setBannerState({ tone: 'sent', text: 'Action Sent — Waiting for Confirmation...' });
      playTone(440, 80, soundEnabled);

      // Arm 2.5s watchdog — restores exact right control state (normal vs forced switch)
      if (watchdogRef.current !== null) window.clearTimeout(watchdogRef.current);
      watchdogRef.current = window.setTimeout(() => {
        watchdogRef.current = null;
        setWaitingForInput(true);
        if (wasForceSwitch) {
          setOpenDrawer('party');
          setBannerState({
            tone: 'danger',
            text: 'Switch Not Confirmed — Select a Replacement Again',
          });
        } else {
          setBannerState({
            tone: 'active',
            text: 'Action Not Confirmed (2.5s Watchdog) — Controls Re-Armed, Click Again',
          });
        }
        pushLog('system', 'Watchdog re-armed controls after dropped packet (no soft-lock).');
        playTone(260, 140, soundEnabled, 'sawtooth');
      }, 2500);

      if (transportMode === 'live') {
        wsRef.current?.send(JSON.stringify(payload));
        return;
      }

      // Offline Simulator execution
      const engine = simEngineRef.current;
      if (!engine) return;
      const result = resolveSimulatorAction(engine, payload);

      if (result.dropped) {
        // Simulate mGBA TCP drop mid-click AND status(mgbaConnected:false) — watchdog must survive!
        const dropNotice = window.setTimeout(() => {
          pushLog(
            'system',
            'Simulated mGBA link drop mid-click (status: mgbaConnected=false). Watchdog remains armed...'
          );
        }, 350);
        frameTimersRef.current.push(dropNotice);
        return;
      }

      // Simulate Lua actionApplied ACK after 120ms, then stream ROM frames
      const ackTimer = window.setTimeout(() => {
        if (watchdogRef.current !== null) {
          window.clearTimeout(watchdogRef.current);
          watchdogRef.current = null;
        }
      }, 120);
      frameTimersRef.current.push(ackTimer);

      result.frames.forEach((frame, idx) => {
        const t = window.setTimeout(() => {
          applyIncomingState(frame);
          if (frame.lastMessage.includes('fainted')) {
            playTone(190, 200, soundEnabled, 'square');
          } else if (frame.lastMessage.includes('used')) {
            playTone(340, 75, soundEnabled);
          }
        }, 380 + idx * 540);
        frameTimersRef.current.push(t);
      });
    },
    [waitingForInput, battleState, transportMode, soundEnabled, pushLog, applyIncomingState]
  );

  // Deduplicated trainer bag items with live quantities
  const groupedBag = useMemo(() => {
    const map = new Map<number, { itemId: number; firstSlot: number; count: number }>();
    battleState.availableItems.forEach((itemId, slotIdx) => {
      if (!itemId) return;
      const existing = map.get(itemId);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(itemId, { itemId, firstSlot: slotIdx, count: 1 });
      }
    });
    return Array.from(map.values());
  }, [battleState.availableItems]);

  const activePartyMember = battleState.partyData[battleState.p2MonIndex];

  const handleMoveClick = (moveSlot: number) => {
    if (!waitingForInput || battleState.forceSwitch || battleState.battleEnded) return;
    const moveId = battleState.p2Moves[moveSlot];
    if (!moveId || battleState.p2PP[moveSlot] <= 0) return;

    const meta = MOVES_DB[moveId];
    const isSingleTarget = !meta || meta.target === 'single';

    if (battleState.isDoubleBattle && isSingleTarget) {
      const livingFoes = [
        { id: battleState.p1BattlerId, sp: battleState.p1MonSpecies, hp: battleState.p1MonCurrentHP },
        { id: battleState.p1BattlerId2, sp: battleState.p1MonSpecies2, hp: battleState.p1MonCurrentHP2 },
      ].filter((f) => f.sp > 0 && f.hp > 0 && f.id <= 3);

      if (livingFoes.length > 1) {
        setPendingMoveTargetSlot(moveSlot);
        return;
      }
      dispatchAction({
        actionType: 0,
        actionIndex: moveSlot,
        moveTarget: livingFoes[0]?.id ?? 0xff,
      });
      return;
    }

    dispatchAction({ actionType: 0, actionIndex: moveSlot, moveTarget: 0xff });
  };

  const handleBagItemClick = (bagSlot: number, itemId: number) => {
    if (!waitingForInput || battleState.forceSwitch) return;
    const meta = ITEMS_DB[itemId];
    if (meta && meta.kind === 'x_stat') {
      dispatchAction({
        actionType: 2,
        actionIndex: bagSlot,
        targetPartyIndex: 0xff,
        itemId,
      });
      return;
    }
    setPendingItemTarget({ slot: bagSlot, itemId });
  };

  const controlsLocked = !waitingForInput || Boolean(battleState.forceSwitch) || Boolean(battleState.battleEnded);
  const bannerClasses: Record<typeof bannerState.tone, string> = {
    active: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200',
    sent: 'border-amber-500/40 bg-amber-500/15 text-amber-200',
    waiting: 'border-slate-700 bg-slate-800/80 text-slate-300',
    danger: 'border-rose-500/50 bg-rose-500/15 text-rose-200',
    ended: 'border-sky-500/40 bg-sky-500/15 text-sky-200',
  };

  const hoveredMoveId = hoveredMoveSlot !== null ? battleState.p2Moves[hoveredMoveSlot] : 0;
  const hoveredMoveMeta = hoveredMoveId ? MOVES_DB[hoveredMoveId] : null;

  return (
    <div className="min-h-screen bg-[#0b1220] text-slate-100">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-8 px-6 py-3.5">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              loadScenario(scenario);
            }}
            className="font-display text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
          >
            Emerald 2P Bridge
          </a>

          <nav className="hidden items-center gap-5 md:flex" aria-label="Simulator scenarios">
            {SCENARIO_TABS.map((tab) => {
              const active = transportMode === 'simulator' && scenario === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => loadScenario(tab.id)}
                  className={`border-b-2 pb-0.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-emerald-400 text-slate-100'
                      : 'border-transparent text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => {
              if (transportMode === 'simulator') {
                clearTimers();
                setTransportMode('live');
                setWaitingForInput(false);
                setBannerState({ tone: 'waiting', text: 'Connecting to Live Relay (:8080)...' });
              } else {
                loadScenario(scenario);
              }
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 whitespace-nowrap shrink-0"
          >
            <Radio className="h-3.5 w-3.5" />
            {transportMode === 'simulator' ? 'Connect Live Relay' : 'Use Offline Simulator'}
          </button>
        </div>
      </header>

      {/* Mobile scenario bar */}
      <div className="flex gap-2 overflow-x-auto border-b border-slate-800 bg-slate-900/60 px-4 py-2 md:hidden">
        {SCENARIO_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => loadScenario(tab.id)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
              transportMode === 'simulator' && scenario === tab.id
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-800 text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main 2-Column Battle Workspace */}
      <main id="top" className="mx-auto grid max-w-[1380px] gap-6 px-6 py-6 lg:grid-cols-12">
        {/* Left Column: Arena & Controls */}
        <section className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
          {/* Quiet metadata & utility strip */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span>{transportMode === 'simulator' ? 'Offline Preview Engine' : 'Live mGBA WebSocket (:8080)'}</span>
              <span aria-hidden="true">·</span>
              <span>{battleState.isDoubleBattle ? 'Double Battle' : 'Single Battle'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">Turn {battleState.turnCount || 1}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">624-Byte RAM Contract</span>
            </div>

            <div className="flex items-center gap-2">
              {transportMode === 'simulator' && (
                <button
                  type="button"
                  onClick={() => {
                    if (simEngineRef.current) {
                      simEngineRef.current.dropNextAction = true;
                      pushLog('system', 'Armed simulated link drop for your next click.');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-amber-500/60 hover:text-amber-200 whitespace-nowrap"
                >
                  <WifiOff className="h-3.5 w-3.5" />
                  Arm Drop Test
                </button>
              )}

              <button
                type="button"
                onClick={() => setSoundEnabled((s) => !s)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 whitespace-nowrap"
                aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              >
                {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                {soundEnabled ? 'SFX On' : 'Muted'}
              </button>

              <button
                type="button"
                onClick={() => loadScenario(scenario)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>
          </div>

          {/* Turn State Banner */}
          <div
            className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-sm font-semibold ${bannerClasses[bannerState.tone]}`}
            role="status"
          >
            <span>{bannerState.text}</span>
            {transportMode === 'live' && (
              <span className="font-mono-num text-xs opacity-80">
                {wsStatus === 'connected'
                  ? 'mGBA Connected'
                  : wsStatus === 'waiting_mgba'
                    ? 'Waiting for mGBA'
                    : 'Relay Offline'}
              </span>
            )}
          </div>

          {/* Battle Stage */}
          <BattleArena state={battleState} />

          {/* Command Deck */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
            {/* Move Grid */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {battleState.p2Moves.map((moveId, slotIdx) => {
                const moveMeta = moveId ? MOVES_DB[moveId] : null;
                const typeId = activePartyMember?.types[slotIdx] ?? moveMeta?.type ?? 0;
                const typeMeta = GEN3_TYPES[typeId] || GEN3_TYPES[0];
                const curPP = battleState.p2PP[slotIdx] ?? 0;
                const maxPP = activePartyMember?.ppMax[slotIdx] ?? moveMeta?.pp ?? 0;
                const disabled = controlsLocked || !moveId || curPP <= 0;

                return (
                  <button
                    key={slotIdx}
                    type="button"
                    disabled={disabled}
                    onMouseEnter={() => setHoveredMoveSlot(slotIdx)}
                    onMouseLeave={() => setHoveredMoveSlot(null)}
                    onClick={() => handleMoveClick(slotIdx)}
                    className={`flex items-center justify-between rounded-lg border px-4 py-3 text-left transition-all duration-150 ${
                      disabled
                        ? 'cursor-not-allowed border-slate-800 bg-slate-950/60 opacity-45'
                        : 'border-slate-700 bg-slate-800/80 hover:-translate-y-0.5 hover:border-emerald-500 hover:bg-slate-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-display text-sm font-bold text-slate-100">
                        {moveId ? getMoveName(moveId) : '---'}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                        {moveId > 0 && (
                          <>
                            <span
                              className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-white"
                              style={{ backgroundColor: typeMeta.color }}
                            >
                              {typeMeta.name}
                            </span>
                            <span>{getMoveCategory(moveMeta?.power ?? 0, typeId)}</span>
                            <span className="font-mono-num">
                              Pwr {moveMeta?.power ? moveMeta.power : '—'}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    {moveId > 0 && (
                      <div className="font-mono-num shrink-0 text-right text-xs font-semibold text-slate-300">
                        PP {curPP}/{maxPP || curPP}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Quiet move description line */}
            <div className="mt-2.5 min-h-[20px] text-xs text-slate-400">
              {hoveredMoveMeta
                ? `${hoveredMoveMeta.name}: ${hoveredMoveMeta.description} (Accuracy ${hoveredMoveMeta.accuracy}%)`
                : 'Hover a move to inspect power, category, and effect.'}
            </div>

            {/* Secondary Action Strip */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-800 pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!waitingForInput && !battleState.forceSwitch}
                  onClick={() => setOpenDrawer((d) => (d === 'party' ? 'none' : 'party'))}
                  className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    openDrawer === 'party'
                      ? 'border-emerald-500 bg-emerald-600/20 text-emerald-200'
                      : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-45'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  Party ({battleState.partyData.filter((m) => m.species > 0 && m.curHP > 0).length}/
                  {battleState.partyData.filter((m) => m.species > 0).length})
                </button>

                <button
                  type="button"
                  disabled={controlsLocked}
                  onClick={() => setOpenDrawer((d) => (d === 'bag' ? 'none' : 'bag'))}
                  className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    openDrawer === 'bag'
                      ? 'border-emerald-500 bg-emerald-600/20 text-emerald-200'
                      : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-45'
                  }`}
                >
                  <Briefcase className="h-3.5 w-3.5" />
                  Trainer Bag ({battleState.availableItems.filter(Boolean).length})
                </button>
              </div>

              <button
                type="button"
                disabled={controlsLocked}
                onClick={() => setForfeitOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/50 px-4 py-2 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500/15 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
              >
                <Flag className="h-3.5 w-3.5" />
                Forfeit
              </button>
            </div>

            {/* Expandable Party Drawer */}
            {openDrawer === 'party' && (
              <div className="mt-4 border-t border-slate-800 pt-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold text-slate-100">
                    {battleState.forceSwitch
                      ? 'Choose Replacement Pokemon'
                      : 'Player 2 Party — Switch or Inspect'}
                  </h2>
                  <span className="text-xs text-slate-400">
                    Active slots are locked from switching
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {battleState.partyData.map((mon, idx) => {
                    if (!mon.species) return null;
                    const isActive =
                      idx === battleState.p2MonIndex ||
                      (Boolean(battleState.isDoubleBattle) && idx === battleState.p2MonIndex2);
                    const canSwitch = waitingForInput && !isActive && mon.curHP > 0;
                    const statusInfo = mon.status !== 'NONE' ? STATUS_META[mon.status] : null;
                    const pct = mon.maxHP > 0 ? Math.round((mon.curHP / mon.maxHP) * 100) : 0;

                    return (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <PokemonSprite speciesId={mon.species} className="h-10 w-10 shrink-0" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-display text-sm font-bold text-slate-100">
                                {getSpeciesName(mon.species)}
                              </span>
                              {statusInfo && (
                                <span
                                  className={`rounded px-1 py-0.5 font-mono-num text-[10px] font-bold ${statusInfo.bg} ${statusInfo.text}`}
                                >
                                  {statusInfo.label}
                                </span>
                              )}
                            </div>
                            <div className="font-mono-num text-xs text-slate-400">
                              Lv.{mon.level} · HP {mon.curHP}/{mon.maxHP} ({pct}%)
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInspectSlot(idx)}
                            className="rounded-md border border-slate-700 p-1.5 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
                            aria-label={`Inspect ${getSpeciesName(mon.species)}`}
                          >
                            <Info className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={!canSwitch}
                            onClick={() =>
                              dispatchAction({ actionType: 1, actionIndex: idx })
                            }
                            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                              canSwitch
                                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                                : 'cursor-not-allowed bg-slate-800 text-slate-500'
                            }`}
                          >
                            {isActive ? 'In Battle' : mon.curHP === 0 ? 'Fainted' : 'Send Out'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Expandable Trainer Bag Drawer */}
            {openDrawer === 'bag' && (
              <div className="mt-4 border-t border-slate-800 pt-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold text-slate-100">
                    Opponent Trainer Bag
                  </h2>
                  <span className="text-xs text-slate-400">
                    Deduplicated live inventory · Bench & active targeting
                  </span>
                </div>
                {groupedBag.length === 0 ? (
                  <p className="text-xs text-slate-400">No trainer bag items remaining.</p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {groupedBag.map((entry) => (
                      <button
                        key={entry.itemId}
                        type="button"
                        disabled={controlsLocked}
                        onClick={() => handleBagItemClick(entry.firstSlot, entry.itemId)}
                        className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-800/80 px-3.5 py-2.5 text-left transition-colors hover:border-emerald-500 hover:bg-slate-800 disabled:opacity-45"
                      >
                        <div>
                          <div className="font-display text-sm font-bold text-slate-100">
                            {getItemName(entry.itemId)}
                          </div>
                          <div className="text-xs text-slate-400">
                            {ITEMS_DB[entry.itemId]?.description || 'Trainer battle item'}
                          </div>
                        </div>
                        <span className="font-mono-num shrink-0 pl-3 text-xs font-bold text-emerald-400">
                          x{entry.count}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Right Column: Live Battle Log & Protocol Inspector */}
        <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
          <div className="flex h-[540px] flex-col rounded-xl border border-slate-800 bg-slate-900/90">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <div>
                <h2 className="font-display text-sm font-bold text-slate-100">
                  ROM-Confirmed Battle Log
                </h2>
                <p className="text-xs text-slate-400">
                  Driven by msgSequenceId · Real target IDs in doubles
                </p>
              </div>
              <span className="font-mono-num text-xs text-slate-400">
                seq #{battleState.msgSequenceId}
              </span>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto px-4 py-3 text-sm">
              {logEntries.map((entry) => {
                if (entry.kind === 'turn') {
                  return (
                    <div
                      key={entry.id}
                      className="flex items-center gap-2 pt-2 text-xs font-semibold text-slate-400"
                    >
                      <span className="h-px flex-1 bg-slate-800" />
                      <span className="font-mono-num">{entry.text}</span>
                      <span className="h-px flex-1 bg-slate-800" />
                    </div>
                  );
                }
                if (entry.kind === 'system') {
                  return (
                    <div
                      key={entry.id}
                      className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200"
                    >
                      {entry.text}
                    </div>
                  );
                }
                return (
                  <div
                    key={entry.id}
                    className="leading-relaxed text-slate-200"
                  >
                    {entry.text}
                  </div>
                );
              })}
              <div ref={logBottomRef} />
            </div>

            <div className="border-t border-slate-800 px-4 py-2.5">
              <button
                type="button"
                onClick={() => setShowPacketInspector((v) => !v)}
                className="inline-flex w-full items-center justify-between text-xs font-medium text-slate-400 transition-colors hover:text-slate-100"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Code2 className="h-3.5 w-3.5" />
                  624-Byte EWRAM Wire Telemetry
                </span>
                <span>{showPacketInspector ? 'Hide' : 'Inspect'}</span>
              </button>
            </div>
          </div>

          {showPacketInspector && (
            <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 text-xs">
              <div className="flex items-center justify-between text-slate-400">
                <span className="font-display font-semibold text-slate-200">
                  Latest RAM & Action Snapshot
                </span>
                <span className="font-mono-num">
                  attacker={battleState.lastMoveAttacker} · target={battleState.lastMoveTarget}
                </span>
              </div>
              <pre className="font-mono-num mt-2 max-h-48 overflow-auto rounded-lg bg-slate-900 p-3 text-[11px] leading-relaxed text-emerald-300">
                {JSON.stringify(
                  {
                    waiting: battleState.waiting,
                    msgSequenceId: battleState.msgSequenceId,
                    battleEnded: battleState.battleEnded,
                    isDoubleBattle: battleState.isDoubleBattle,
                    forceSwitch: battleState.forceSwitch,
                    p1BattlerId: battleState.p1BattlerId,
                    p1BattlerId2: battleState.p1BattlerId2,
                    lastMoveAttacker: battleState.lastMoveAttacker,
                    lastMoveTarget: battleState.lastMoveTarget,
                    lastWireAction,
                  },
                  null,
                  2
                )}
              </pre>
            </div>
          )}
        </aside>
      </main>

      {/* Interactive Modals */}
      <MoveTargetModal
        open={pendingMoveTargetSlot !== null}
        moveName={
          pendingMoveTargetSlot !== null
            ? getMoveName(battleState.p2Moves[pendingMoveTargetSlot])
            : ''
        }
        state={battleState}
        onSelect={(targetBattlerId) => {
          if (pendingMoveTargetSlot === null) return;
          dispatchAction({
            actionType: 0,
            actionIndex: pendingMoveTargetSlot,
            moveTarget: targetBattlerId,
          });
        }}
        onClose={() => setPendingMoveTargetSlot(null)}
      />

      <ItemTargetModal
        open={pendingItemTarget !== null}
        bagSlot={pendingItemTarget?.slot ?? 0}
        itemId={pendingItemTarget?.itemId ?? 0}
        state={battleState}
        onSelect={(slot, itemId, targetPartyIndex) =>
          dispatchAction({
            actionType: 2,
            actionIndex: slot,
            targetPartyIndex,
            itemId,
          })
        }
        onClose={() => setPendingItemTarget(null)}
      />

      <PokemonInfoModal
        member={inspectSlot !== null ? battleState.partyData[inspectSlot] : null}
        slotIndex={inspectSlot ?? 0}
        onClose={() => setInspectSlot(null)}
      />

      <ForfeitModal
        open={forfeitOpen}
        onConfirm={() => dispatchAction({ actionType: 3, actionIndex: 0 })}
        onCancel={() => setForfeitOpen(false)}
      />
    </div>
  );
}
