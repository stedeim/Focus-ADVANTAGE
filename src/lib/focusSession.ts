/** Timer transitions use deadlines, not interval counts. No network or credentials. */
export const FOCUS_SECONDS = 25 * 60;
export const HISTORY_LIMIT = 50;

export type FocusSession = {
  id: string;
  mission: string;
  totalSeconds: number;
  remainingMs: number;
  endsAt: number | null;
};

export type CompletedFocusSession = {
  id: string;
  mission: string;
  durationSeconds: number;
  completedAt: number;
  fullBlock: boolean;
};

export type FocusState = { session: FocusSession | null; history: CompletedFocusSession[]; pendingCloud?: CompletedFocusSession[] };
export type FocusTransition = { state: FocusState; completed?: CompletedFocusSession };
export const emptyFocusState = (): FocusState => ({ session: null, history: [] });
export const focusStorageKey = (owner: string) => `focus_sessions_v1:${encodeURIComponent(owner)}`;

export function createFocusId(source: Pick<Crypto, 'getRandomValues'> & Partial<Pick<Crypto, 'randomUUID'>> = crypto): string {
  if (source.randomUUID) return source.randomUUID();
  const bytes = source.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function remainingMilliseconds(session: FocusSession, now: number): number {
  return Math.max(0, Math.min(session.remainingMs, session.endsAt === null ? session.remainingMs : session.endsAt - now));
}

export function startFocus(state: FocusState, now: number, id: string, mission: string): FocusState {
  if (state.session && state.session.endsAt !== null) return state;
  const session = state.session ?? {
    id, mission: mission.trim() || 'Deep Work Session', totalSeconds: FOCUS_SECONDS,
    remainingMs: FOCUS_SECONDS * 1000, endsAt: null,
  };
  return { ...state, session: { ...session, endsAt: now + session.remainingMs } };
}

function completeFocus(state: FocusState, now: number, fullBlock: boolean): FocusTransition {
  const session = state.session;
  if (!session) return { state };
  const durationSeconds = fullBlock ? session.totalSeconds : Math.floor((session.totalSeconds * 1000 - remainingMilliseconds(session, now)) / 1000);
  if (durationSeconds < 1) return { state };
  const completed = { id: session.id, mission: session.mission, durationSeconds, completedAt: fullBlock ? session.endsAt ?? now : now, fullBlock };
  // Persist removal and history together before notifying the app. Repeated finish,
  // resume events or reloading an already-completed timer cannot count it again.
  if (state.history.some((item) => item.id === session.id)) return { state: { ...state, session: null } };
  return { state: { session: null, history: [completed, ...state.history].slice(0, HISTORY_LIMIT), pendingCloud: [...(state.pendingCloud ?? []), completed] }, completed };
}

export function reconcileFocus(state: FocusState, now: number): FocusTransition {
  return state.session?.endsAt != null && remainingMilliseconds(state.session, now) === 0
    ? completeFocus(state, now, true) : { state };
}

export function pauseFocus(state: FocusState, now: number): FocusTransition {
  const reconciled = reconcileFocus(state, now);
  if (reconciled.completed || !reconciled.state.session) return reconciled;
  const session = reconciled.state.session;
  return { state: { ...state, session: { ...session, remainingMs: remainingMilliseconds(session, now), endsAt: null } } };
}

export function finishFocus(state: FocusState, now: number): FocusTransition {
  const reconciled = reconcileFocus(state, now);
  return reconciled.completed ? reconciled : completeFocus(reconciled.state, now, false);
}

export const resetFocus = (state: FocusState): FocusState => ({ ...state, session: null });

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const timestamp = (value: unknown): value is number => finite(value) && value >= 0 && value <= 8.64e15;
export const isCompletedFocusSession = (item: unknown): item is CompletedFocusSession => {
  if (!item || typeof item !== 'object') return false;
  const value = item as CompletedFocusSession;
  return typeof value.id === 'string' && typeof value.mission === 'string' && finite(value.durationSeconds) &&
    value.durationSeconds > 0 && value.durationSeconds <= FOCUS_SECONDS && timestamp(value.completedAt) && typeof value.fullBlock === 'boolean';
};

export function mergeFocusHistory(state: FocusState, incoming: CompletedFocusSession[]): FocusState {
  const sessions = new Map(incoming.filter(isCompletedFocusSession).map((item) => [item.id, item]));
  // Keep durable local records while their cloud copy is being retried.
  for (const item of state.history) sessions.set(item.id, item);
  return { ...state, pendingCloud: state.pendingCloud ?? [], history: [...sessions.values()].sort((a, b) => b.completedAt - a.completedAt).slice(0, HISTORY_LIMIT) };
}

export function parseFocusState(raw: string | null): FocusState {
  try {
    const value = JSON.parse(raw || 'null');
    if (!value || !Array.isArray(value.history)) return emptyFocusState();
    const history: CompletedFocusSession[] = value.history.filter((item: CompletedFocusSession) =>
      item && typeof item.id === 'string' && typeof item.mission === 'string' && finite(item.durationSeconds) &&
      item.durationSeconds > 0 && item.durationSeconds <= FOCUS_SECONDS && timestamp(item.completedAt) && typeof item.fullBlock === 'boolean',
    ).slice(0, HISTORY_LIMIT);
    const s = value.session;
    const validSession = s && typeof s.id === 'string' && typeof s.mission === 'string' &&
      s.totalSeconds === FOCUS_SECONDS && finite(s.remainingMs) && s.remainingMs > 0 && s.remainingMs <= FOCUS_SECONDS * 1000 &&
      (s.endsAt === null || timestamp(s.endsAt));
    const pendingCloud = Array.isArray(value.pendingCloud)
      ? value.pendingCloud.filter(isCompletedFocusSession) : history;
    return { history, session: validSession ? s : null, pendingCloud };
  } catch { return emptyFocusState(); }
}
