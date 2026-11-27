import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import type { User } from '@supabase/supabase-js';
import { useWorkspace } from '../src/hooks/useWorkspace';
import { emptyWorkspace, workspaceKey, type WorkspaceDraft } from '../src/lib/workspaceStore';
import type { CloudProfile } from '../src/services/cloudProfile';

type Services = NonNullable<Parameters<typeof useWorkspace>[2]>;
type Hook = ReturnType<typeof useWorkspace>;
const a = { id: 'synthetic-a' } as User;
const b = { id: 'synthetic-b' } as User;
const profile = (user: User, patch: Partial<CloudProfile> = {}): CloudProfile => ({
  id: user.id, email: null, name: null, onboarding: null, current_mission: null, last_review: null,
  streak: 0, premium_active: false, ...patch,
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}

function harness(api: Services) {
  const storage = new Map<string, string>();
  const writes: string[] = [];
  const timers = new Map<number, () => void>();
  const renders: { owner: string; mission: string; review: string }[] = [];
  const globals = new Map<string, PropertyDescriptor | undefined>();
  let timerId = 0;
  let value!: Hook;
  let root: ReturnType<typeof create> | undefined;
  function setGlobal(key: string, newValue: unknown) {
    globals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, value: newValue });
  }
  setGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  setGlobal('window', {
    setTimeout(fn: () => void) { timers.set(++timerId, fn); return timerId; },
    clearTimeout(id: number) { timers.delete(id); },
  });
  setGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, data: string) => { writes.push(key); storage.set(key, data); },
  });
  function Probe({ user }: { user: User | null }) {
    value = useWorkspace(user, true, api);
    renders.push({ owner: value.owner, mission: value.data.current_mission, review: value.data.last_review });
    return null;
  }
  return {
    storage, writes, renders,
    get value() { return value; },
    cached(owner: string): WorkspaceDraft {
      return JSON.parse(storage.get(workspaceKey(owner))!);
    },
    seed(owner: string, draft: WorkspaceDraft) {
      storage.set(workspaceKey(owner), JSON.stringify(draft));
    },
    async show(user: User | null) {
      await act(async () => {
        const element = createElement(Probe, { user });
        if (root) root.update(element);
        else root = create(element);
      });
    },
    async tick() {
      await act(async () => {
        const queued = [...timers.values()];
        timers.clear();
        for (const callback of queued) callback();
      });
    },
    async close() {
      try {
        await act(async () => root?.unmount());
        assert.equal(timers.size, 0);
      } finally {
        for (const [key, descriptor] of globals) {
          if (descriptor) Object.defineProperty(globalThis, key, descriptor);
          else Reflect.deleteProperty(globalThis, key);
        }
      }
    },
  };
}

test('switching from populated A to null-field B never renders A data under B', async (t) => {
  const h = harness({
    load: async (user) => profile(user, user.id === a.id
      ? { current_mission: 'A mission', last_review: 'A review', streak: 8 } : {}),
    save: async () => assert.fail('a hydration must not write to cloud'),
  });
  t.after(h.close);
  await h.show(a);
  assert.equal(h.value.data.last_review, 'A review');
  await h.show(b);
  assert.deepEqual(h.value.data, emptyWorkspace());
  assert.ok(h.renders.filter(({ owner }) => owner === `user:${b.id}`).every(({ mission, review }) => !mission && !review));
});

test('authoritative null fields clear clean cached values instead of being treated as unknown', async (t) => {
  const h = harness({
    load: async (user) => profile(user),
    save: async () => assert.fail('clearing from a cloud response must not upload old data'),
  });
  t.after(h.close);
  h.seed(`user:${b.id}`, {
    data: { onboarding: { workType: 'Old', capacity: 'Old', goal30Days: 'Old' }, current_mission: 'Stale mission', last_review: 'Stale review', streak: 9 },
    dirty: {},
  });
  await h.show(b);
  assert.deepEqual(h.value.data, emptyWorkspace());
  assert.deepEqual(h.cached(`user:${b.id}`).data, emptyWorkspace());
  await h.tick();
});

test('late A hydration is discarded after B has loaded', async (t) => {
  const pendingA = deferred<CloudProfile>();
  const h = harness({
    load: (user) => user.id === a.id ? pendingA.promise : Promise.resolve(profile(b, { current_mission: 'B mission' })),
    save: async () => assert.fail('unexpected save'),
  });
  t.after(h.close);
  await h.show(a);
  assert.equal(h.value.phase, 'loading');
  await h.show(b);
  await act(async () => pendingA.resolve(profile(a, { current_mission: 'Late A mission' })));
  assert.equal(h.value.data.current_mission, 'B mission');
  assert.equal(h.storage.has(workspaceKey(`user:${a.id}`)), false);
});

test('retained update and retry callbacks from A cannot mutate B', async (t) => {
  const loads: string[] = [];
  const h = harness({
    load: async (user) => {
      loads.push(user.id);
      if (user.id === b.id) throw new Error('Fixture load failed');
      return profile(user);
    },
    save: async () => assert.fail('unexpected save'),
  });
  t.after(h.close);
  await h.show(a);
  const stale = h.value;
  await h.show(null);
  await act(async () => stale.update({ current_mission: 'Wrong owner' }));
  assert.deepEqual(h.value.data, emptyWorkspace());
  assert.deepEqual(h.cached(`user:${a.id}`).data, emptyWorkspace());
  await h.show(b);
  assert.equal(h.value.phase, 'error');
  await act(async () => stale.retry());
  assert.deepEqual(loads, [a.id, b.id]);
  assert.deepEqual(h.value.data, emptyWorkspace());
});

test('signing out returns to the untouched separate guest draft', async (t) => {
  const h = harness({
    load: async (user) => profile(user, { current_mission: 'Signed-in mission' }),
    save: async () => assert.fail('guest draft cannot sync'),
  });
  t.after(h.close);
  await h.show(null);
  await act(async () => h.value.update({ current_mission: 'Guest mission' }));
  await h.show(a);
  assert.equal(h.value.data.current_mission, 'Signed-in mission');
  await h.show(null);
  assert.equal(h.value.data.current_mission, 'Guest mission');
  assert.deepEqual(h.cached('guest').dirty, {});
});

test('failed cloud hydration does not import legacy globals or write workspace data', async (t) => {
  const h = harness({
    load: async () => { throw new Error('Fixture load failed'); },
    save: async () => assert.fail('failed hydration must not sync'),
  });
  t.after(h.close);
  h.storage.set('focus_current_mission', 'Legacy unscoped mission');
  h.storage.set('focus_last_review', 'Legacy unscoped review');
  await h.show(a);
  assert.equal(h.value.phase, 'error');
  assert.deepEqual(h.value.data, emptyWorkspace());
  await h.tick();
  assert.deepEqual(h.writes, []);
});

test('failed save preserves the dirty draft until a confirmed retry', async (t) => {
  const writes: unknown[] = [];
  const h = harness({
    load: async (user) => profile(user),
    save: async (id, patch) => { writes.push([id, patch]); return writes.length > 1; },
  });
  t.after(h.close);
  await h.show(a);
  await act(async () => h.value.update({ last_review: 'Pending review' }));
  assert.equal(h.value.statuses.last_review, 'saving');
  await h.tick();
  assert.equal(h.value.statuses.last_review, 'error');
  assert.deepEqual(h.cached(`user:${a.id}`).dirty, { last_review: true });
  await act(async () => h.value.retry());
  await h.tick();
  assert.equal(h.value.statuses.last_review, 'cloud');
  assert.deepEqual(h.cached(`user:${a.id}`).dirty, {});
  assert.deepEqual(writes, [[a.id, { last_review: 'Pending review' }], [a.id, { last_review: 'Pending review' }]]);
});

test('hydration merges and uploads only dirty fields from the same owner', async (t) => {
  const writes: unknown[] = [];
  const h = harness({
    load: async (user) => profile(user, { current_mission: 'Cloud mission', last_review: 'Cloud review' }),
    save: async (id, patch) => { writes.push([id, patch]); return true; },
  });
  t.after(h.close);
  h.seed('guest', { data: { ...emptyWorkspace(), current_mission: 'Guest-only' }, dirty: {} });
  h.seed(`user:${a.id}`, {
    data: { ...emptyWorkspace(), current_mission: 'A pending', last_review: 'A stale clean value' },
    dirty: { current_mission: true },
  });
  await h.show(b);
  await h.tick();
  assert.equal(h.value.data.current_mission, 'Cloud mission');
  assert.deepEqual(writes, []);
  await h.show(a);
  assert.equal(h.value.data.current_mission, 'A pending');
  assert.equal(h.value.data.last_review, 'Cloud review');
  await h.tick();
  assert.deepEqual(writes, [[a.id, { current_mission: 'A pending' }]]);
});

test('late save response for A does not overwrite B workspace or status', async (t) => {
  const pendingA = deferred<boolean>();
  const h = harness({
    load: async (user) => profile(user),
    save: (id) => id === a.id ? pendingA.promise : Promise.resolve(true),
  });
  t.after(h.close);
  await h.show(a);
  await act(async () => h.value.update({ current_mission: 'A pending' }));
  await h.tick();
  await h.show(b);
  await act(async () => h.value.update({ current_mission: 'B pending' }));
  await h.tick();
  await act(async () => pendingA.resolve(false));
  assert.equal(h.value.data.current_mission, 'B pending');
  assert.equal(h.value.statuses.current_mission, 'cloud');
  assert.deepEqual(h.cached(`user:${a.id}`).dirty, { current_mission: true });
});
