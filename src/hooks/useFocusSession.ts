import { useEffect, useRef, useState } from 'react';
import { App as NativeApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  CompletedFocusSession, FocusState, FocusTransition, createFocusId, emptyFocusState, finishFocus,
  focusStorageKey, parseFocusState, pauseFocus, reconcileFocus, remainingMilliseconds,
  resetFocus, startFocus, mergeFocusHistory, FOCUS_SECONDS,
} from '../lib/focusSession';
import { syncTimerEndNotification } from '../lib/timerNotifications';

/** Mounted above the tab views, so Home/Focus navigation never stops a session. */
export function useFocusSession(owner: string | null, onComplete: (session: CompletedFocusSession) => void) {
  const [view, setView] = useState<{ owner: string | null; state: FocusState }>({ owner: null, state: emptyFocusState() });
  const [now, setNow] = useState(Date.now);
  const [saveFailed, setSaveFailed] = useState(false);
  const current = useRef(view);
  const latestOwner = useRef(owner);
  latestOwner.current = owner;
  const completeCallback = useRef(onComplete);
  completeCallback.current = onComplete;
  const dirty = useRef(false);
  const pendingCompletion = useRef<CompletedFocusSession | undefined>(undefined);

  const apply = (transition: FocusTransition, activeOwner: string, timestamp: number) => {
    if (latestOwner.current !== activeOwner || current.current.owner !== activeOwner) return;
    if (activeOwner === 'guest' && transition.state.pendingCloud?.length) {
      transition = { ...transition, state: { ...transition.state, pendingCloud: [] } };
    }
    if (transition.completed) pendingCompletion.current = transition.completed;
    if (transition.state !== current.current.state || dirty.current) {
      try {
        localStorage.setItem(focusStorageKey(activeOwner), JSON.stringify(transition.state));
        dirty.current = false;
        setSaveFailed(false);
      } catch { dirty.current = true; setSaveFailed(true); }
      current.current = { owner: activeOwner, state: transition.state };
      setView(current.current);
    }
    setNow(timestamp);
    void syncTimerEndNotification(transition.state.session, timestamp);
    // Do not publish cloud/streak side effects before local completion is durable.
    // If storage is temporarily full/blocked, retry it on the next lifecycle tick.
    if (!dirty.current && pendingCompletion.current) {
      const completed = pendingCompletion.current;
      pendingCompletion.current = undefined;
      completeCallback.current(completed);
    }
  };

  const transact = (activeOwner: string, operation: (state: FocusState, timestamp: number) => FocusTransition) => {
    const commit = () => {
      if (latestOwner.current !== activeOwner || current.current.owner !== activeOwner) return;
      // The lock serializes tabs in supported browsers. Refresh the durable state
      // inside the lock, while keeping unsaved in-memory work if storage failed.
      if (!dirty.current) {
        try {
          current.current = { owner: activeOwner, state: parseFocusState(localStorage.getItem(focusStorageKey(activeOwner))) };
          setView(current.current);
        } catch { setSaveFailed(true); }
      }
      const timestamp = Date.now();
      apply(operation(current.current.state, timestamp), activeOwner, timestamp);
    };
    if (navigator.locks) return navigator.locks.request(focusStorageKey(activeOwner), commit).catch(() => setSaveFailed(true));
    commit();
    return Promise.resolve();
  };

  useEffect(() => {
    let state = emptyFocusState();
    dirty.current = false;
    pendingCompletion.current = undefined;
    setSaveFailed(false);
    if (owner) {
      try { state = parseFocusState(localStorage.getItem(focusStorageKey(owner))); }
      catch { setSaveFailed(true); }
    }
    current.current = { owner, state };
    setView(current.current);
    void syncTimerEndNotification(state.session);
    if (!owner) return;

    const tick = () => {
      if (latestOwner.current !== owner) return;
      void transact(owner, reconcileFocus);
    };
    const reload = (event: StorageEvent) => {
      if (event.key !== focusStorageKey(owner) || dirty.current) return;
      current.current = { owner, state: parseFocusState(event.newValue) };
      setView(current.current);
      tick();
    };
    tick();
    const interval = window.setInterval(tick, 1000);
    window.addEventListener('focus', tick);
    window.addEventListener('pageshow', tick);
    window.addEventListener('storage', reload);
    document.addEventListener('visibilitychange', tick);
    const nativeListener = Capacitor.isNativePlatform()
      ? NativeApp.addListener('appStateChange', tick) : null;
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', tick);
      window.removeEventListener('pageshow', tick);
      window.removeEventListener('storage', reload);
      document.removeEventListener('visibilitychange', tick);
      void nativeListener?.then((listener) => listener.remove()).catch(() => undefined);
    };
  }, [owner]);

  const run = (operation: (state: FocusState, timestamp: number) => FocusTransition) => {
    if (!owner || current.current.owner !== owner) return Promise.resolve();
    return transact(owner, operation);
  };
  // Never expose the previous owner's session for the render before the effect runs.
  const state = view.owner === owner ? view.state : emptyFocusState();
  return {
    session: state.session, history: state.history, pendingCloud: state.pendingCloud ?? [], saveFailed,
    mergeHistory: (sessions: CompletedFocusSession[]) => run((state) => ({ state: mergeFocusHistory(state, sessions) })),
    acknowledgeCloud: (id: string) => run((state) => ({ state: { ...state, pendingCloud: (state.pendingCloud ?? []).filter((item) => item.id !== id) } })),
    timeLeft: state.session ? Math.ceil(remainingMilliseconds(state.session, now) / 1000) : FOCUS_SECONDS,
    isActive: state.session?.endsAt != null,
    start: (mission: string) => run((state, timestamp) => {
      const reconciled = reconcileFocus(state, timestamp);
      if (reconciled.completed) return reconciled;
      return { state: startFocus(state, timestamp, state.session?.id ?? createFocusId(), mission) };
    }),
    pause: () => run(pauseFocus),
    finish: () => run(finishFocus),
    reset: () => run((state, timestamp) => {
      const reconciled = reconcileFocus(state, timestamp);
      return reconciled.completed ? reconciled : { state: resetFocus(state) };
    }),
  };
}
