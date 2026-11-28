import { FOCUS_SECONDS, HISTORY_LIMIT, isCompletedFocusSession, type CompletedFocusSession } from '../lib/focusSession';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { displayNameFromUser, getSupabaseClient } from '../lib/supabaseClient';
import { OnboardingAnswers } from '../types/onboarding';

export type CloudProfile = {
  id: string;
  email: string | null;
  name: string | null;
  onboarding: OnboardingAnswers | null;
  current_mission: string | null;
  last_review: string | null;
  streak: number;
  premium_active: boolean;
};

export type ProfilePatch = {
  onboarding?: OnboardingAnswers | null;
  current_mission?: string | null;
  last_review?: string | null;
  streak?: number;
};

type ProfileClient = Pick<SupabaseClient, 'from'>;

const isOnboardingAnswers = (value: unknown): value is OnboardingAnswers => {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Partial<OnboardingAnswers>;
  return (
    typeof candidate.workType === 'string' &&
    typeof candidate.capacity === 'string' &&
    typeof candidate.goal30Days === 'string'
  );
};

const toCloudProfile = (row: Record<string, unknown>, ownerId: string): CloudProfile => ({
  id: ownerId,
  email: typeof row.email === 'string' ? row.email : null,
  name: typeof row.name === 'string' ? row.name : null,
  onboarding: isOnboardingAnswers(row.onboarding) ? row.onboarding : null,
  current_mission: typeof row.current_mission === 'string' ? row.current_mission : null,
  last_review: typeof row.last_review === 'string' ? row.last_review : null,
  streak: typeof row.streak === 'number' && Number.isFinite(row.streak) ? row.streak : 0,
  premium_active: row.premium_active === true,
});

export async function fetchProfile(
  userId: string,
  supabase: ProfileClient | null = getSupabaseClient(),
): Promise<CloudProfile | null> {
  if (!supabase) throw new Error('Cloud profile is unavailable.');
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) throw new Error('Could not load cloud profile.');
  if (!data) return null;
  if (data.id !== userId) throw new Error('Cloud profile owner did not match.');
  return toCloudProfile(data, userId);
}

export async function saveProfile(
  userId: string,
  patch: ProfilePatch,
  supabase: ProfileClient | null = getSupabaseClient(),
): Promise<boolean> {
  if (!supabase) return false;

  // Allow-list editable fields at runtime too; never write billing or identity.
  const changes: ProfilePatch = {};
  for (const key of ['onboarding', 'current_mission', 'last_review', 'streak'] as const) {
    const value = patch[key];
    if (value !== undefined) Object.assign(changes, { [key]: value });
  }
  if (!Object.keys(changes).length) return false;

  try {
    const { data, error } = await supabase.from('profiles')
      .update({ ...changes, updated_at: new Date().toISOString() })
      .eq('id', userId)
      .select('id')
      .maybeSingle();
    return !error && data?.id === userId;
  } catch {
    return false;
  }
}

export async function ensureProfile(
  user: User,
  supabase: ProfileClient | null = getSupabaseClient(),
): Promise<CloudProfile> {
  if (!supabase) throw new Error('Cloud profile is unavailable.');
  const existing = await fetchProfile(user.id, supabase);
  if (existing) return existing;

  // Create only after a successful read found no row. Database defaults supply
  // onboarding, mission, review, streak and entitlement. Do not upsert.
  const { data, error } = await supabase.from('profiles').insert({
    id: user.id,
    email: user.email ?? null,
    name: displayNameFromUser(user),
  }).select('*').maybeSingle();

  if (error?.code === '23505') {
    const concurrentlyCreated = await fetchProfile(user.id, supabase);
    if (concurrentlyCreated) return concurrentlyCreated;
  }
  if (error || !data || data.id !== user.id) throw new Error('Could not create cloud profile.');
  return toCloudProfile(data, user.id);
}

export async function recordFocusSession(input: {
  sessionId: string;
  userId: string;
  mission: string;
  durationSeconds: number;
  completedAt: number;
}, supabase: ProfileClient | null = getSupabaseClient()): Promise<boolean> {
  if (!supabase) return false;

  try {
    const { error } = await supabase.from('focus_sessions').insert({
      id: input.sessionId,
      user_id: input.userId,
      mission: input.mission,
      duration_seconds: input.durationSeconds,
      completed_at: new Date(input.completedAt).toISOString(),
    });

    // Existing session IDs must never modify a profile or replay streak writes.
    if (error) return error.code === '23505';
    // Workspace saves serialize profile edits separately. A session insert must
    // not race a newer mission/streak save by rewriting the profile.
    return true;
  } catch {
    return false;
  }
}

/** RLS applies as well as this explicit owner predicate. Never load another account's history. */
export async function fetchFocusHistory(userId: string, supabase: ProfileClient | null = getSupabaseClient()): Promise<CompletedFocusSession[]> {
  if (!supabase) throw new Error('Cloud history is unavailable.');
  const { data, error } = await supabase.from('focus_sessions')
    .select('id,user_id,mission,duration_seconds,completed_at').eq('user_id', userId)
    .order('completed_at', { ascending: false }).limit(HISTORY_LIMIT);
  if (error) throw new Error('Could not load cloud history.');
  return (data ?? []).map((row) => {
    if (row.user_id !== userId) throw new Error('Cloud session owner did not match.');
    const session = { id: row.id, mission: row.mission ?? 'Deep Work Session', durationSeconds: row.duration_seconds,
      completedAt: Date.parse(row.completed_at), fullBlock: row.duration_seconds === FOCUS_SECONDS };
    if (!isCompletedFocusSession(session)) throw new Error('Cloud session was invalid.');
    return session;
  });
}
