// Focus timer state, lifted OUT of FocusScreen so it survives tab switches.
// Lives in a tiny context provided high up in <App>. Persisted to AsyncStorage too
// so the timer keeps running even if the app reloads (e.g. PWA tab refresh).
//
// Umí jednorázový focus i CYKLUS (rozvrh bloků učení/pauz). Logika cyklu žije
// zde, aby přežila odchod na jinou obrazovku i restart appky — obrazovka jen čte.

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useApp } from './AppContext';

const KEY = 'studygrow:focusTimer:v1';

export type Block = { id: string; kind: 'study' | 'break'; minutes: number };

export type FocusTimerState = {
  running: boolean;
  // Wall-clock end time in ms epoch. We always derive `remaining` from this so the
  // timer is accurate even after the JS engine sleeps (mobile background, tab inactive).
  endsAt: number | null;
  minutes: number; // planned total (aktuálního bloku)
  /** Sekundy zbývající v okamžiku pauzy. Null = neběží pauza. */
  pausedLeft: number | null;
  /** Cyklus (rozvrh): pokud běží, drží bloky a index aktuálního. Null = jednorázový focus. */
  cycle: { blocks: Block[]; index: number } | null;
};

// Co se stalo s dokončeným blokem (podle toho se zapíše session).
type BlockDone = { kind: 'study' | 'break'; minutes: number; completed: boolean; leftSec: number; startedAt: number; finishedAt?: number };

/**
 * Co se s časovačem stalo, zatímco byla appka zavřená. Rozvrh běží dál podle
 * hodin: doběhlé bloky vrátí v `done`, případný rozběhnutý blok v `state`.
 */
export function catchUp(saved: FocusTimerState, now: number): { done: BlockDone[]; state: FocusTimerState | null } {
  const done: BlockDone[] = [];
  let cur = saved;
  while (cur.running && cur.endsAt && cur.endsAt <= now) {
    done.push({
      kind: cur.cycle ? cur.cycle.blocks[cur.cycle.index].kind : 'study',
      minutes: cur.minutes, completed: true, leftSec: 0,
      startedAt: cur.endsAt - cur.minutes * 60_000, finishedAt: cur.endsAt,
    });
    const next = cur.cycle?.blocks[cur.cycle.index + 1];
    if (!cur.cycle || !next) return { done, state: null };
    cur = { ...cur, minutes: next.minutes, endsAt: cur.endsAt + next.minutes * 60_000, cycle: { blocks: cur.cycle.blocks, index: cur.cycle.index + 1 } };
  }
  return { done, state: cur.running ? cur : null };
}

type Ctx = {
  state: FocusTimerState;
  remaining: number; // seconds, clamped at 0
  /** Start a fresh single timer for `minutes`. */
  start: (minutes: number) => void;
  /** Start a cycle from the given blocks (runs them back-to-back). */
  startCycle: (blocks: Block[]) => void;
  pause: () => void;
  resume: () => void;
  giveUp: () => void;
  reset: () => void;
};

const FocusCtx = createContext<Ctx | null>(null);

export function FocusTimerProvider({ children }: { children: React.ReactNode }) {
  const { state: app, addSession, hydrated } = useApp();
  const [state, setState] = useState<FocusTimerState>({ running: false, endsAt: null, minutes: 25, pausedLeft: null, cycle: null });
  const [remaining, setRemaining] = useState(25 * 60);
  const firedRef = useRef(false);
  const startedAtRef = useRef<number>(0);
  const loadedRef = useRef(false); // uložený časovač je načtený → smí se přepisovat

  // Zápis odstudovaného bloku. Je tady (ne na obrazovce Focus), aby se zapsal,
  // i když uživatel Focus po spuštění appky vůbec neotevře.
  const blockDoneRef = useRef<(d: BlockDone) => void>(() => {});
  blockDoneRef.current = (d) => {
    if (d.kind === 'study') {
      addSession({
        startedAt: d.startedAt,
        plannedMinutes: d.minutes,
        completedMinutes: d.completed ? d.minutes : Math.max(0, Math.round((d.minutes * 60 - d.leftSec) / 60)),
        completed: d.completed,
        plant: app.settings.focusTheme,
      }, d.finishedAt);
    }
    if (d.completed) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  // Hydrate from disk once so a refresh doesn't lose a running timer/cycle.
  // Až po načtení dat appky — jinak by je načtení přepsalo i s novým zápisem.
  useEffect(() => {
    if (!hydrated || loadedRef.current) return;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY);
        if (!raw || loadedRef.current) return;
        const saved = JSON.parse(raw) as FocusTimerState;
        if (saved.running && saved.pausedLeft != null) {
          startedAtRef.current = Date.now() - (saved.minutes * 60 - saved.pausedLeft) * 1000;
          setState(saved);
          setRemaining(saved.pausedLeft);
        } else if (saved.running && saved.endsAt) {
          const { done, state: rest } = catchUp(saved, Date.now());
          // Nejdřív smazat doběhlý časovač, ať se po dalším spuštění nezapíše podruhé.
          const idle: FocusTimerState = { running: false, endsAt: null, minutes: saved.minutes, pausedLeft: null, cycle: null };
          if (done.length) await AsyncStorage.setItem(KEY, JSON.stringify(rest ?? idle));
          done.forEach((d) => blockDoneRef.current(d));
          if (rest?.endsAt) {
            startedAtRef.current = rest.endsAt - rest.minutes * 60_000;
            setState(rest);
            setRemaining(Math.max(0, Math.round((rest.endsAt - Date.now()) / 1000)));
          }
        }
      } catch {} finally {
        loadedRef.current = true;
      }
    })();
  }, [hydrated]);

  // Persist whenever state changes.
  useEffect(() => {
    if (!loadedRef.current) return;
    AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  }, [state]);

  // Spustí konkrétní blok (nebo jednorázový focus). Interní.
  const runTimer = useCallback((minutes: number, cycle: { blocks: Block[]; index: number } | null) => {
    loadedRef.current = true;
    firedRef.current = false;
    startedAtRef.current = Date.now();
    const endsAt = Date.now() + minutes * 60 * 1000;
    setState({ running: true, endsAt, minutes, pausedLeft: null, cycle });
    setRemaining(minutes * 60);
  }, []);

  // Tick: derive remaining seconds from wall clock — accurate across sleeps.
  useEffect(() => {
    if (!state.running || !state.endsAt || state.pausedLeft != null) return;
    const tick = () => {
      const left = Math.round((state.endsAt! - Date.now()) / 1000);
      if (left <= 0) {
        setRemaining(0);
        if (!firedRef.current) {
          firedRef.current = true;
          // ohlas dokončený blok (zápis session)
          blockDoneRef.current({
            kind: state.cycle ? state.cycle.blocks[state.cycle.index].kind : 'study',
            minutes: state.minutes,
            completed: true,
            leftSec: 0,
            startedAt: startedAtRef.current,
            finishedAt: state.endsAt!,
          });
          // pokud je cyklus a je další blok → spustíme ho
          if (state.cycle && state.cycle.index + 1 < state.cycle.blocks.length) {
            const nextIdx = state.cycle.index + 1;
            const nb = state.cycle.blocks[nextIdx];
            runTimer(nb.minutes, { blocks: state.cycle.blocks, index: nextIdx });
            return;
          }
        }
        setState((s) => ({ ...s, running: false, endsAt: null, cycle: null }));
      } else {
        setRemaining(left);
      }
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [state.running, state.endsAt, state.pausedLeft, state.cycle, state.minutes, runTimer]);

  const start = useCallback((minutes: number) => runTimer(minutes, null), [runTimer]);

  const startCycle = useCallback((blocks: Block[]) => {
    if (!blocks.length) return;
    runTimer(blocks[0].minutes, { blocks, index: 0 });
  }, [runTimer]);

  const pause = useCallback(() => {
    setState((s) => {
      if (!s.running || s.pausedLeft != null || !s.endsAt) return s;
      const left = Math.max(0, Math.round((s.endsAt - Date.now()) / 1000));
      return { ...s, endsAt: null, pausedLeft: left };
    });
  }, []);

  const resume = useCallback(() => {
    setState((s) => {
      if (!s.running || s.pausedLeft == null) return s;
      return { ...s, endsAt: Date.now() + s.pausedLeft * 1000, pausedLeft: null };
    });
  }, []);

  useEffect(() => {
    if (state.pausedLeft != null) setRemaining(state.pausedLeft);
  }, [state.pausedLeft]);

  const giveUp = useCallback(() => {
    if (!firedRef.current) {
      firedRef.current = true;
      // ohlas nedokončený blok (jen study se počítá; obrazovka rozhodne)
      const left = remaining;
      blockDoneRef.current({
        kind: state.cycle ? state.cycle.blocks[state.cycle.index].kind : 'study',
        minutes: state.minutes,
        completed: false,
        leftSec: left,
        startedAt: startedAtRef.current,
      });
    }
    setState((s) => ({ ...s, running: false, endsAt: null, pausedLeft: null, cycle: null }));
  }, [remaining, state.cycle, state.minutes]);

  const reset = useCallback(() => {
    firedRef.current = false;
    setState((s) => ({ ...s, running: false, endsAt: null, pausedLeft: null, cycle: null }));
  }, []);

  return <FocusCtx.Provider value={{ state, remaining, start, startCycle, pause, resume, giveUp, reset }}>{children}</FocusCtx.Provider>;
}

export function useFocusTimer(): Ctx {
  const c = useContext(FocusCtx);
  if (!c) throw new Error('useFocusTimer must be used within FocusTimerProvider');
  return c;
}
