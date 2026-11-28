import { useEffect, useRef, useState } from 'react';
import { fetchFocusHistory, recordFocusSession } from '../services/cloudProfile';
import type { useFocusSession } from './useFocusSession';

type Focus = ReturnType<typeof useFocusSession>;
const services = { load: fetchFocusHistory, save: recordFocusSession };

/** The timer commits its outbox atomically with completion. Network failures never remove it. */
export function useFocusCloud(userId: string | null, owner: string, focus: Focus, api = services) {
  const current = useRef({ userId, owner, focus });
  current.current = { userId, owner, focus };
  const generation = useRef(0);
  const runner = useRef<(refresh?: boolean) => void>(() => undefined);
  const [view, setView] = useState({ owner, syncing: false, failed: false });
  const pendingKey = focus.pendingCloud.map((item) => item.id).join(',');

  useEffect(() => {
    const runId = ++generation.current;
    let busy = false;
    let historyLoaded = false;
    const active = () => generation.current === runId && current.current.owner === owner && current.current.userId === userId;
    const sync = async () => {
      if (!userId || busy || !active()) return;
      busy = true;
      setView({ owner, syncing: true, failed: false });
      let failed = false;
      try {
        if (!historyLoaded) {
          try {
            const history = await api.load(userId);
            if (!active()) return;
            await current.current.focus.mergeHistory(history);
            historyLoaded = true;
          } catch { failed = true; }
        }
        if (current.current.focus.saveFailed) { failed = true; return; }
        // Snapshot the durable queue, retaining entries until the server confirms each insert.
        const pending = [...current.current.focus.pendingCloud];
        for (const session of pending) {
          if (!active()) return;
          const saved = await api.save({ sessionId: session.id, userId, mission: session.mission,
            durationSeconds: session.durationSeconds, completedAt: session.completedAt });
          if (!active()) return;
          if (!saved) { failed = true; break; }
          await current.current.focus.acknowledgeCloud(session.id);
        }
      } catch { failed = true; }
      finally {
        busy = false;
        if (active()) setView({ owner, syncing: false, failed });
      }
    };
    runner.current = (refresh = false) => { if (refresh) historyLoaded = false; void sync(); };
    runner.current();
    const interval = window.setInterval(() => runner.current(true), 30_000);
    const retry = () => runner.current(true);
    window.addEventListener('online', retry);
    window.addEventListener('focus', retry);
    document.addEventListener('visibilitychange', retry);
    return () => {
      generation.current += 1;
      window.clearInterval(interval);
      window.removeEventListener('online', retry);
      window.removeEventListener('focus', retry);
      document.removeEventListener('visibilitychange', retry);
    };
  }, [userId, owner, api]);

  useEffect(() => { if (pendingKey) runner.current(); }, [pendingKey]);
  return { syncing: view.owner === owner && view.syncing, failed: view.owner === owner && view.failed,
    retry: () => runner.current(true) };
}
