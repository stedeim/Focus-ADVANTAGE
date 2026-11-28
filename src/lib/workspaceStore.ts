import type { OnboardingAnswers } from '../types/onboarding';

export type WorkspaceData = {
  onboarding: OnboardingAnswers | null;
  current_mission: string;
  last_review: string;
  streak: number;
};
export type WorkspaceField = keyof WorkspaceData;
export type WorkspaceDraft = { data: WorkspaceData; dirty: Partial<Record<WorkspaceField, true>> };
export const WORKSPACE_FIELDS: WorkspaceField[] = ['onboarding', 'current_mission', 'last_review', 'streak'];
export const workspaceKey = (owner: string) => `focus_workspace_v2:${encodeURIComponent(owner)}`;
export const emptyWorkspace = (): WorkspaceData => ({ onboarding: null, current_mission: '', last_review: '', streak: 0 });
const normalize = (value: unknown): WorkspaceData => {
  const data = value && typeof value === 'object' ? value as Partial<WorkspaceData> : {};
  const onboarding = data.onboarding && typeof data.onboarding.workType === 'string' &&
    typeof data.onboarding.capacity === 'string' && typeof data.onboarding.goal30Days === 'string' ? data.onboarding : null;
  return {
    onboarding,
    current_mission: typeof data.current_mission === 'string' ? data.current_mission : '',
    last_review: typeof data.last_review === 'string' ? data.last_review : '',
    streak: Number.isSafeInteger(data.streak) && data.streak >= 0 ? data.streak : 0,
  };
};
export function readWorkspace(owner: string): WorkspaceDraft {
  try {
    const saved = JSON.parse(localStorage.getItem(workspaceKey(owner)) || 'null');
    const dirty: WorkspaceDraft['dirty'] = {};
    for (const field of WORKSPACE_FIELDS) if (saved?.dirty?.[field] === true) dirty[field] = true;
    return { data: normalize(saved?.data), dirty };
  } catch { return { data: emptyWorkspace(), dirty: {} }; }
}
export function writeWorkspace(owner: string, draft: WorkspaceDraft): boolean {
  try { localStorage.setItem(workspaceKey(owner), JSON.stringify(draft)); return true; }
  catch { return false; }
}
export function hydrateWorkspace(profile: unknown, sameOwnerDraft: WorkspaceDraft): WorkspaceDraft {
  const data = normalize(profile);
  for (const field of WORKSPACE_FIELDS) {
    // Only drafts read from the authenticated owner's key can enter this merge.
    if (sameOwnerDraft.dirty[field]) Object.assign(data, { [field]: sameOwnerDraft.data[field] });
  }
  return { data, dirty: { ...sameOwnerDraft.dirty } };
}

/** Legacy global data is never imported automatically, especially not on sign-in. */
export function hasLegacyGuestDraft(): boolean {
  try {
    const user = JSON.parse(localStorage.getItem('focus_user') || 'null');
    return localStorage.getItem('focus_guest') === 'true' && user?.email === 'guest@focusadvantage.app' &&
      ['focus_current_mission', 'focus_last_review', 'focus_onboarding'].some((key) => Boolean(localStorage.getItem(key)));
  } catch { return false; }
}
export function restoreLegacyGuestDraft(): WorkspaceData | null {
  if (!hasLegacyGuestDraft()) return null;
  try {
    return normalize({
      current_mission: localStorage.getItem('focus_current_mission'),
      last_review: localStorage.getItem('focus_last_review'),
      onboarding: JSON.parse(localStorage.getItem('focus_onboarding') || 'null'),
      streak: Number(localStorage.getItem('focus_streak') || '0'),
    });
  } catch { return null; }
}
