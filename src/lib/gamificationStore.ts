import type { CompletedFocusSession } from './focusSession';

/** Separate from WorkspaceData.streak, which counts full 25-minute blocks, not days. */
export const GAMIFICATION_SCHEMA = 1 as const;
export const gamificationKey = (owner: string) => `gamification_v1:${encodeURIComponent(owner)}`;

export const XP = {
  lockinProxy: 12,
  shortBlock: 8,
  deepBlock: 15,
  dailyCap: 80,
  maxXpBlocksPerDay: 3,
} as const;

export const DEEP_BLOCK_SECONDS = 45 * 60;
export const EVENT_RETENTION_DAYS = 120;

export const LEVELS = [
  { level: 1, nameId: 'gam.level.1' as const, xp: 0 },
  { level: 2, nameId: 'gam.level.2' as const, xp: 300 },
  { level: 3, nameId: 'gam.level.3' as const, xp: 1_000 },
  { level: 4, nameId: 'gam.level.4' as const, xp: 2_500 },
  { level: 5, nameId: 'gam.level.5' as const, xp: 5_000 },
  { level: 6, nameId: 'gam.level.6' as const, xp: 9_000 },
] as const;

export type EventType =
  | 'lockin_full' | 'lockin_compressed' | 'lockin_proxy'
  | 'deep_block' | 'short_block' | 'recovery_break'
  | 'transition' | 'precommit' | 'rest_day'
  | 'weekly_review' | 'weekly_reset_proxy' | 'monthly_review';

export type GamificationEvent = {
  key: string;
  type: EventType;
  date: string;
  at: string;
  xp: number;
  source: 'focus_session' | 'morning_lockin' | 'sunday_review' | 'manual';
};

export type DayRecord = {
  date: string;
  kept: boolean;
  keptBy?: 'lockin' | 'block' | 'rest' | 'pass';
  xpEarned: number;
  xpBlocks: number;
};

export type WeekRecord = {
  weekStart: string;
  daysKept: number;
  target: number;
  restDaysUsed: number;
  passUsed: boolean;
  resetDone: boolean;
  status: 'in_progress' | 'on_target' | 'below_target';
};

export type GamificationSettings = {
  weeklyTarget: 3 | 4 | 5 | 6;
  reviewDay: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  wakeTime: string;
  bedtime: string;
  lockInProxyCutoff: string;
  dailyNudge: boolean;
};

export type RhythmStatus = 'active' | 'paused' | 'ended';

export type GamificationState = {
  schemaVersion: 1;
  owner: string;
  settings: GamificationSettings;
  totalXp: number;
  daysKeptTotal: number;
  rhythm: { weeks: number; status: RhythmStatus };
  days: Record<string, DayRecord>;
  weeks: Record<string, WeekRecord>;
  events: GamificationEvent[];
  activeChallenge?: { id: string; startedAt: string; progress: number };
  unlocks: string[];
};

export type ApplyResult = {
  state: GamificationState;
  applied: boolean;
  dayKept: boolean;
  firstKeptToday: boolean;
  levelUp: boolean;
  previousLevel: number;
  nextLevel: number;
};

const isHhMm = (value: unknown): value is string =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

export const defaultSettings = (): GamificationSettings => ({
  weeklyTarget: 5,
  reviewDay: 0,
  // Documented defaults until the Owner sets wake/bed times. Cutoff is wake + 2 hours.
  wakeTime: '07:00',
  bedtime: '22:00',
  lockInProxyCutoff: '09:00',
  dailyNudge: false,
});

export const emptyGamification = (owner: string): GamificationState => ({
  schemaVersion: 1,
  owner,
  settings: defaultSettings(),
  totalXp: 0,
  daysKeptTotal: 0,
  rhythm: { weeks: 0, status: 'active' },
  days: {},
  weeks: {},
  events: [],
  unlocks: [],
});

export function deriveLevel(totalXp: number): number {
  let level = 1;
  for (const row of LEVELS) {
    if (totalXp >= row.xp) level = row.level;
  }
  return level;
}

export function localDate(at: Date): string {
  const y = at.getFullYear();
  const m = String(at.getMonth() + 1).padStart(2, '0');
  const d = String(at.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDate(date: string, hours = 0, minutes = 0): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, hours, minutes, 0, 0);
}

/** Week runs from the chosen review day to the next one. */
export function weekStartFor(date: string, reviewDay: number): string {
  const start = parseLocalDate(date);
  const delta = (start.getDay() - reviewDay + 7) % 7;
  start.setDate(start.getDate() - delta);
  return localDate(start);
}

export function addDays(date: string, days: number): string {
  const next = parseLocalDate(date);
  next.setDate(next.getDate() + days);
  return localDate(next);
}

function minutesOfDay(at: Date): number {
  return at.getHours() * 60 + at.getMinutes();
}

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/** True when the start is within 60 minutes of the set bedtime (wraps midnight). */
export function startsNearBedtime(start: Date, bedtime: string): boolean {
  const bed = parseMinutes(bedtime);
  const startMin = minutesOfDay(start);
  const diff = Math.min(Math.abs(startMin - bed), 24 * 60 - Math.abs(startMin - bed));
  return diff <= 60;
}

export function startsBeforeCutoff(start: Date, cutoff: string): boolean {
  return minutesOfDay(start) < parseMinutes(cutoff);
}

const clone = (state: GamificationState): GamificationState => JSON.parse(JSON.stringify(state));

function dayRecord(state: GamificationState, date: string): DayRecord {
  return state.days[date] ?? { date, kept: false, xpEarned: 0, xpBlocks: 0 };
}

function weekRecord(state: GamificationState, weekStart: string): WeekRecord {
  return state.weeks[weekStart] ?? {
    weekStart,
    daysKept: 0,
    target: state.settings.weeklyTarget,
    restDaysUsed: 0,
    passUsed: false,
    resetDone: false,
    status: 'in_progress',
  };
}

function recountWeekDays(state: GamificationState, weekStart: string): number {
  let count = 0;
  for (let i = 0; i < 7; i++) {
    const date = addDays(weekStart, i);
    if (state.days[date]?.kept) count += 1;
  }
  return count;
}

function closeWeek(week: WeekRecord): WeekRecord {
  if (week.status !== 'in_progress') return week;
  return { ...week, status: week.daysKept >= week.target ? 'on_target' : 'below_target' };
}

function applyRhythmOnClosedWeek(state: GamificationState, week: WeekRecord): void {
  if (week.status === 'on_target') {
    if (state.rhythm.status === 'active') state.rhythm.weeks += 1;
    return;
  }
  if (week.status !== 'below_target') return;
  const previousStart = addDays(week.weekStart, -7);
  const previous = state.weeks[previousStart];
  const twoMissed = previous?.status === 'below_target' && !week.resetDone && !previous.resetDone;
  if (twoMissed) {
    state.rhythm.status = 'ended';
    return;
  }
  if (state.rhythm.status === 'active') state.rhythm.status = 'paused';
}

/** Close any weeks that ended before `today`, including empty skipped weeks. */
export function finalizeWeeksThrough(state: GamificationState, today: string): GamificationState {
  const next = clone(state);
  const currentStart = weekStartFor(today, next.settings.reviewDay);
  const known = Object.keys(next.weeks).sort();
  const first = known[0] ?? currentStart;
  for (let cursor = first; cursor < currentStart; cursor = addDays(cursor, 7)) {
    const week = weekRecord(next, cursor);
    week.daysKept = recountWeekDays(next, cursor);
    const closed = closeWeek(week);
    const wasOpen = next.weeks[cursor]?.status === 'in_progress' || !next.weeks[cursor];
    next.weeks[cursor] = closed;
    if (wasOpen) applyRhythmOnClosedWeek(next, closed);
  }
  return next;
}

export function applyFocusSession(
  input: GamificationState,
  session: CompletedFocusSession,
  now: Date = new Date(),
): ApplyResult {
  const previousLevel = deriveLevel(input.totalXp);
  const start = new Date(session.completedAt - session.durationSeconds * 1000);
  const date = localDate(Number.isFinite(start.getTime()) ? start : new Date(session.completedAt));
  const key = `focus:${session.completedAt}`;
  let state = finalizeWeeksThrough(input, localDate(now));
  if (state.events.some((event) => event.key === key || (event.source === 'focus_session' && event.at === new Date(session.completedAt).toISOString()))) {
    return { state, applied: false, dayKept: false, firstKeptToday: false, levelUp: false, previousLevel, nextLevel: previousLevel };
  }

  const weekStart = weekStartFor(date, state.settings.reviewDay);
  const day = dayRecord(state, date);
  const week = weekRecord(state, weekStart);

  let type: EventType = 'short_block';
  let rawXp = 0;
  let keptBy: DayRecord['keptBy'];
  let countsAsBlock = false;

  if (session.fullBlock) {
    countsAsBlock = true;
    const firstFullToday = !state.events.some((event) => event.date === date && event.source === 'focus_session' && (event.type === 'short_block' || event.type === 'deep_block' || event.type === 'lockin_proxy'));
    if (firstFullToday && startsBeforeCutoff(start, state.settings.lockInProxyCutoff)) {
      type = 'lockin_proxy';
      rawXp = XP.lockinProxy;
      keptBy = 'lockin';
    } else if (session.durationSeconds >= DEEP_BLOCK_SECONDS) {
      type = 'deep_block';
      rawXp = XP.deepBlock;
      keptBy = 'block';
    } else {
      type = 'short_block';
      rawXp = XP.shortBlock;
      keptBy = 'block';
    }
    if (startsNearBedtime(start, state.settings.bedtime)) rawXp = 0;
    if (day.xpBlocks >= XP.maxXpBlocksPerDay) rawXp = 0;
  }

  const room = Math.max(0, XP.dailyCap - day.xpEarned);
  const xp = Math.min(rawXp, room);
  const firstKeptToday = Boolean(session.fullBlock && !day.kept);

  if (session.fullBlock) {
    if (!day.kept) {
      day.kept = true;
      day.keptBy = keptBy;
      state.daysKeptTotal += 1;
      if (state.daysKeptTotal >= 66 && !state.unlocks.includes('badge:66-days')) {
        state.unlocks = [...state.unlocks, 'badge:66-days'];
      }
    }
    if (countsAsBlock && xp > 0) day.xpBlocks += 1;
  }

  day.xpEarned += xp;
  state.days[date] = day;
  state.totalXp += xp;
  week.daysKept = recountWeekDays(state, weekStart);
  if (week.status === 'in_progress' && week.daysKept >= week.target) week.status = 'on_target';
  state.weeks[weekStart] = week;

  const cutoff = addDays(localDate(now), -EVENT_RETENTION_DAYS);
  state.events = [...state.events, {
    key,
    type,
    date,
    at: new Date(session.completedAt).toISOString(),
    xp,
    source: 'focus_session' as const,
  }].filter((event) => event.date >= cutoff);

  const nextLevel = deriveLevel(state.totalXp);
  return {
    state,
    applied: true,
    dayKept: Boolean(session.fullBlock),
    firstKeptToday,
    levelUp: nextLevel > previousLevel,
    previousLevel,
    nextLevel,
  };
}

export function readGamification(owner: string): GamificationState {
  const fallback = emptyGamification(owner);
  try {
    const raw = JSON.parse(localStorage.getItem(gamificationKey(owner)) || 'null');
    if (!raw || raw.schemaVersion !== 1 || raw.owner !== owner) return fallback;
    const settings = { ...defaultSettings(), ...(raw.settings && typeof raw.settings === 'object' ? raw.settings : {}) };
    if (![3, 4, 5, 6].includes(settings.weeklyTarget)) settings.weeklyTarget = 5;
    if (![0, 1, 2, 3, 4, 5, 6].includes(settings.reviewDay)) settings.reviewDay = 0;
    if (!isHhMm(settings.wakeTime)) settings.wakeTime = '07:00';
    if (!isHhMm(settings.bedtime)) settings.bedtime = '22:00';
    if (!isHhMm(settings.lockInProxyCutoff)) settings.lockInProxyCutoff = '09:00';
    settings.dailyNudge = settings.dailyNudge === true;
    return {
      ...fallback,
      settings,
      totalXp: Number.isFinite(raw.totalXp) && raw.totalXp >= 0 ? raw.totalXp : 0,
      daysKeptTotal: Number.isSafeInteger(raw.daysKeptTotal) && raw.daysKeptTotal >= 0 ? raw.daysKeptTotal : 0,
      rhythm: raw.rhythm && (raw.rhythm.status === 'active' || raw.rhythm.status === 'paused' || raw.rhythm.status === 'ended')
        ? { weeks: Number.isSafeInteger(raw.rhythm.weeks) && raw.rhythm.weeks >= 0 ? raw.rhythm.weeks : 0, status: raw.rhythm.status }
        : fallback.rhythm,
      days: raw.days && typeof raw.days === 'object' ? raw.days : {},
      weeks: raw.weeks && typeof raw.weeks === 'object' ? raw.weeks : {},
      events: Array.isArray(raw.events) ? raw.events : [],
      unlocks: Array.isArray(raw.unlocks) ? raw.unlocks.filter((item: unknown) => typeof item === 'string') : [],
      activeChallenge: raw.activeChallenge && typeof raw.activeChallenge.id === 'string' ? raw.activeChallenge : undefined,
    };
  } catch {
    return fallback;
  }
}

export function writeGamification(owner: string, state: GamificationState): boolean {
  try {
    localStorage.setItem(gamificationKey(owner), JSON.stringify({ ...state, owner }));
    return true;
  } catch {
    return false;
  }
}

export function applyAndSaveFocusSession(owner: string, session: CompletedFocusSession, now: Date = new Date()): ApplyResult {
  const result = applyFocusSession(readGamification(owner), session, now);
  if (result.applied) writeGamification(owner, result.state);
  return result;
}
