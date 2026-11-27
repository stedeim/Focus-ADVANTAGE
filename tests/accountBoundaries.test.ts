import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { create, act } from 'react-test-renderer';
import type { User, SupabaseClient } from '@supabase/supabase-js';
import { usePremiumAccess } from '../src/hooks/usePremiumAccess';
import { useSupabaseSession } from '../src/hooks/useSupabaseSession';
import { signOutSupabase } from '../src/lib/supabaseClient';
import { Dashboard } from '../src/components/Dashboard';
import { emptyWorkspace, readWorkspace, writeWorkspace, workspaceKey, hasLegacyGuestDraft, restoreLegacyGuestDraft } from '../src/lib/workspaceStore';

function defer<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>((r) => { resolve = r; }); return { promise, resolve }; }
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

test('premium is immediately scoped to the active owner; false/null cannot retain prior access', async () => {
  const responses = [defer<boolean | null>(), defer<boolean | null>(), defer<boolean | null>()];
  let i = 0; const lookup = () => responses[i++].promise;
  let active = false;
  const renders: { owner: string | null; active: boolean }[] = [];
  function Probe({ owner, refresh = 0 }: { owner: string | null; refresh?: number }) {
    active = usePremiumAccess(owner, owner ? `${owner}@example.invalid` : '', true, refresh, false, lookup);
    renders.push({ owner, active }); return null;
  }
  let root: ReturnType<typeof create>;
  await act(async () => { root = create(createElement(Probe, { owner: 'A' })); responses[0].resolve(true); });
  assert.equal(active, true);
  await act(async () => { root.update(createElement(Probe, { owner: 'B' })); });
  assert.equal(active, false);
  assert.ok(renders.filter((r) => r.owner === 'B').every((r) => !r.active));
  await act(async () => { responses[1].resolve(false); }); assert.equal(active, false);
  await act(async () => { root.update(createElement(Probe, { owner: 'B', refresh: 1 })); responses[2].resolve(null); });
  assert.equal(active, false);
  await act(async () => { root.update(createElement(Probe, { owner: null })); }); assert.equal(active, false);
  await act(async () => { root.unmount(); });
});

test('late premium response from A cannot grant B access', async () => {
  const a = defer<boolean | null>(); const b = defer<boolean | null>();
  const lookup = (email: string) => email === 'A' ? a.promise : b.promise;
  let active = false;
  function Probe({ owner }: { owner: string }) { active = usePremiumAccess(owner, owner, true, 0, false, lookup); return null; }
  let root: ReturnType<typeof create>;
  await act(async () => { root = create(createElement(Probe, { owner: 'A' })); });
  await act(async () => { root.update(createElement(Probe, { owner: 'B' })); });
  await act(async () => { a.resolve(true); b.resolve(false); });
  assert.equal(active, false);
  await act(async () => { root.unmount(); });
});

test('a stale getSession result cannot override a newer signed-out auth event', async () => {
  const initial = defer<any>(); let authEvent!: (event: string, session: any) => void; let unsubscribed = false;
  const client = { auth: {
    getSession: () => initial.promise,
    onAuthStateChange: (callback: typeof authEvent) => { authEvent = callback; return { data: { subscription: { unsubscribe: () => { unsubscribed = true; } } } }; },
  } } as unknown as SupabaseClient;
  let value!: ReturnType<typeof useSupabaseSession>;
  function Probe() { value = useSupabaseSession(client); return null; }
  let root: ReturnType<typeof create>;
  await act(async () => { root = create(createElement(Probe)); });
  await act(async () => { authEvent('SIGNED_OUT', null); });
  assert.equal(value.ready, true); assert.equal(value.user, null);
  await act(async () => { initial.resolve({ data: { session: { user: { id: 'A' } as User } } }); });
  assert.equal(value.user, null);
  await act(async () => { root.unmount(); }); assert.equal(unsubscribed, true);
});

test('failed Supabase sign-out rejects instead of claiming success', async () => {
  const client = { auth: { signOut: async () => ({ error: new Error('Synthetic sign-out failure') }) } } as unknown as SupabaseClient;
  await assert.rejects(signOutSupabase(client), /Synthetic/);
});

test('legacy guest data is preserved but restored only by an explicit local action', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map([
    ['focus_guest', 'true'], ['focus_user', JSON.stringify({ email: 'guest@focusadvantage.app' })],
    ['focus_current_mission', 'Guest only'], ['focus_last_review', 'Guest reflection'],
  ]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) } });
  try {
    assert.deepEqual(readWorkspace('guest').data, emptyWorkspace());
    assert.deepEqual(readWorkspace('user:B').data, emptyWorkspace());
    assert.equal(hasLegacyGuestDraft(), true);
    const restored = restoreLegacyGuestDraft()!;
    assert.equal(restored.current_mission, 'Guest only');
    writeWorkspace('guest', { data: restored, dirty: {} });
    assert.equal(readWorkspace('guest').data.last_review, 'Guest reflection');
    assert.equal(readWorkspace('user:B').data.current_mission, '');
    assert.equal(values.get('focus_current_mission'), 'Guest only');
    assert.equal(values.has(workspaceKey('user:B')), false);
    values.set('focus_user', JSON.stringify({ email: 'member@example.invalid' }));
    assert.equal(hasLegacyGuestDraft(), false);
    assert.equal(restoreLegacyGuestDraft(), null);
  } finally { if (original) Object.defineProperty(globalThis, 'localStorage', original); else Reflect.deleteProperty(globalThis, 'localStorage'); }
});

test('review UI distinguishes unsaved input, pending, failed and confirmed cloud save', async () => {
  const props = {
    mission: '', reviewNote: 'Confirmed note', setMission: () => {}, onMissionStart: () => {}, onSaveReview: () => {}, onOpenPaywall: () => {},
    isPremium: false, showPremiumOffer: false, missionSaveStatus: 'cloud' as const, reviewSaveStatus: 'cloud' as const, onRetrySave: () => {},
  };
  let root: ReturnType<typeof create>;
  await act(async () => { root = create(createElement(Dashboard, props)); });
  await act(async () => { root.root.findByType('textarea').props.onChange({ target: { value: 'Not saved yet' } }); });
  assert.match(JSON.stringify(root.toJSON()), /Unsaved review/);
  await act(async () => { root.update(createElement(Dashboard, { ...props, reviewNote: 'Not saved yet', reviewSaveStatus: 'saving' })); });
  assert.match(JSON.stringify(root.toJSON()), /Saving to cloud/);
  await act(async () => { root.update(createElement(Dashboard, { ...props, reviewNote: 'Not saved yet', reviewSaveStatus: 'error' })); });
  assert.match(JSON.stringify(root.toJSON()), /Cloud save failed/);
  await act(async () => { root.update(createElement(Dashboard, { ...props, reviewNote: 'Not saved yet', reviewSaveStatus: 'cloud' })); });
  assert.match(JSON.stringify(root.toJSON()), /Saved to cloud/);
  await act(async () => { root.unmount(); });
});
