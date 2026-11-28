import type { CompletedFocusSession } from './focusSession';

export type PlanBlock = { id: string; date: string; time: string; title: string; duration: number; kind: string };
export type LockIn = { date: string; priority: string; barrier: string; setup: string[] };
export type WeeklyReview = { week: string; win: string; obstacle: string; next: string };
export type BoundaryNote = { id: string; text: string };
export type PremiumWorkspace = {
  blocks: PlanBlock[];
  lockIn: LockIn | null;
  reviews: WeeklyReview[];
  weeks: number[];
  notes: BoundaryNote[];
};
export const premiumWorkspaceKey = (owner: string) => `focus_premium_tools_v1:${encodeURIComponent(owner)}`;
const blankWorkspace = (): PremiumWorkspace => ({ blocks: [], lockIn: null, reviews: [], weeks: [], notes: [] });

export function readPremiumWorkspace(owner: string): PremiumWorkspace {
  const raw = localStorage.getItem(premiumWorkspaceKey(owner));
  if (!raw) return blankWorkspace();
  const data = JSON.parse(raw) as PremiumWorkspace;
  if (!data || ![data.blocks, data.reviews, data.weeks, data.notes].every(Array.isArray)) {
    throw new Error('Invalid saved Premium data');
  }
  return data;
}

export function updatePremiumWorkspace(owner: string, edit: (current: PremiumWorkspace) => PremiumWorkspace) {
  const updated = edit(readPremiumWorkspace(owner));
  localStorage.setItem(premiumWorkspaceKey(owner), JSON.stringify(updated));
  return updated;
}

export function localDay(date: Date) {
  return [String(date.getFullYear()), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

export function weekStart(date: Date) {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7));
  return localDay(monday);
}

export function summarizeSessions(history: CompletedFocusSession[], days: number, now = new Date()) {
  const buckets = Array.from({ length: days }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1 + index);
    return { date: localDay(date), seconds: 0, sessions: 0, fullBlocks: 0 };
  });
  const byDate = new Map(buckets.map(bucket => [bucket.date, bucket]));
  for (const session of history) {
    if (session.completedAt > now.getTime()) continue;
    const bucket = byDate.get(localDay(new Date(session.completedAt)));
    if (!bucket) continue;
    bucket.seconds += session.durationSeconds;
    bucket.sessions += 1;
    bucket.fullBlocks += Number(session.fullBlock);
  }
  const totals = buckets.reduce((total, bucket) => ({
    seconds: total.seconds + bucket.seconds,
    sessions: total.sessions + bucket.sessions,
    fullBlocks: total.fullBlocks + bucket.fullBlocks,
    activeDays: total.activeDays + Number(bucket.sessions > 0),
  }), { seconds: 0, sessions: 0, fullBlocks: 0, activeDays: 0 });
  return { buckets, ...totals };
}

export function minutesLabel(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return seconds > 0 && minutes === 0 ? '<1 min' : `${minutes} min`;
}
