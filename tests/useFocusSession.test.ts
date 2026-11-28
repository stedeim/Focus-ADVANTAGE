import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import { useFocusSession } from '../src/hooks/useFocusSession';
import { FOCUS_SECONDS, focusStorageKey } from '../src/lib/focusSession';

type Hook = ReturnType<typeof useFocusSession>;
type Completion = Parameters<Parameters<typeof useFocusSession>[1]>[0];

function harness() {
  const windowTarget = new EventTarget();
  const documentTarget = new EventTarget();
  const intervals = new Set<number>();
  const storage = new Map<string, string>();
  const lockTail = new Map<string, Promise<unknown>>();
  let nextInterval = 0;
  let now = 1_800_000_000_000;
  let failWrites = false;
  const roots = new Set<ReturnType<typeof create>>();
  const originals = new Map<string, PropertyDescriptor | undefined>();
  const setGlobal = (name: string, value: unknown) => {
    originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  };
  setGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  setGlobal('window', Object.assign(windowTarget, {
    setInterval: () => { const id = ++nextInterval; intervals.add(id); return id; },
    clearInterval: (id: number) => { intervals.delete(id); },
  }));
  setGlobal('document', documentTarget);
  setGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (failWrites) throw new DOMException('Test write failure', 'QuotaExceededError');
      storage.set(key, value);
    },
  });
  setGlobal('navigator', {
    locks: {
      request: (name: string, callback: () => unknown) => {
        const result = (lockTail.get(name) ?? Promise.resolve()).then(callback);
        lockTail.set(name, result.catch(() => undefined));
        return result;
      },
    },
  });
  const originalNow = Date.now;
  Date.now = () => now;

  return {
    intervals, storage,
    advance: (milliseconds: number) => { now += milliseconds; },
    failWrites: (fail: boolean) => { failWrites = fail; },
    lifecycle: async () => {
      await act(async () => {
        windowTarget.dispatchEvent(new Event('focus'));
        documentTarget.dispatchEvent(new Event('visibilitychange'));
        windowTarget.dispatchEvent(new Event('pageshow'));
      });
    },
    async mount(owner: string | null, onComplete: (session: Completion) => void) {
      let value!: Hook;
      const renders: { owner: string | null; mission: string | undefined }[] = [];
      function Probe(props: { owner: string | null }) {
        value = useFocusSession(props.owner, onComplete);
        renders.push({ owner: props.owner, mission: value.session?.mission });
        return null;
      }
      let root!: ReturnType<typeof create>;
      await act(async () => { root = create(createElement(Probe, { owner })); });
      roots.add(root);
      return {
        renders,
        get hook() { return value; },
        update: async (owner: string | null) => {
          await act(async () => { root.update(createElement(Probe, { owner })); });
        },
        unmount: async () => {
          await act(async () => { root.unmount(); });
          roots.delete(root);
        },
      };
    },
    async close() {
      try {
        await act(async () => { for (const root of roots) root.unmount(); });
        assert.equal(intervals.size, 0, 'all interval handles cleaned up');
      } finally {
        Date.now = originalNow;
        for (const [name, descriptor] of originals) {
          if (descriptor) Object.defineProperty(globalThis, name, descriptor);
          else Reflect.deleteProperty(globalThis, name);
        }
      }
    },
  };
}

test('owner swap never renders the previous owner session and restores it when switching back', async (t) => {
  const h = harness();
  t.after(h.close);
  const a = await h.mount('guest', () => assert.fail('must not complete'));
  await act(async () => { await a.hook.start('Guest mission'); });
  await a.update('user:other');
  assert.equal(a.hook.session, null);
  assert.ok(a.renders.filter(({ owner }) => owner === 'user:other').every(({ mission }) => mission === undefined));
  await a.update('guest');
  assert.equal(a.hook.session?.mission, 'Guest mission');
  assert.equal(h.intervals.size, 1);
});

test('pause persists across unmount and resume preserves session identity and remaining time', async (t) => {
  const h = harness();
  t.after(h.close);
  const a = await h.mount('guest', () => assert.fail('must not complete'));
  await act(async () => { await a.hook.start('Mission'); });
  const id = a.hook.session?.id;
  h.advance(13_000);
  await act(async () => { await a.hook.pause(); });
  await a.unmount();
  assert.equal(h.intervals.size, 0);
  h.advance(90_000);
  const b = await h.mount('guest', () => assert.fail('must not complete'));
  assert.equal(b.hook.timeLeft, FOCUS_SECONDS - 13);
  assert.equal(b.hook.isActive, false);
  await act(async () => { await b.hook.start('Do not replace original mission'); });
  assert.equal(b.hook.session?.id, id);
  assert.equal(b.hook.session?.mission, 'Mission');
  assert.equal(b.hook.isActive, true);
  assert.equal(b.hook.timeLeft, FOCUS_SECONDS - 13);
});

test('multiple lifecycle events and a remount complete an elapsed timer only once', async (t) => {
  const h = harness();
  t.after(h.close);
  const completed: Completion[] = [];
  const a = await h.mount('guest', (session) => completed.push(session));
  await act(async () => { await a.hook.start('Mission'); });
  h.advance((FOCUS_SECONDS + 20) * 1000);
  await h.lifecycle();
  assert.equal(completed.length, 1);
  assert.equal(completed[0].durationSeconds, FOCUS_SECONDS);
  assert.equal(a.hook.session, null);
  await a.unmount();
  const b = await h.mount('guest', (session) => completed.push(session));
  await h.lifecycle();
  assert.equal(completed.length, 1);
  assert.equal(b.hook.history.length, 1);
});

test('failed completion persistence defers callback until a lifecycle save retry succeeds', async (t) => {
  const h = harness();
  t.after(h.close);
  const completed: Completion[] = [];
  const a = await h.mount('guest', (session) => completed.push(session));
  await act(async () => { await a.hook.start('Mission'); });
  h.failWrites(true);
  h.advance(FOCUS_SECONDS * 1000);
  await h.lifecycle();
  assert.equal(a.hook.saveFailed, true);
  assert.equal(completed.length, 0);
  assert.ok(JSON.parse(h.storage.get(focusStorageKey('guest'))!).session);
  h.failWrites(false);
  await h.lifecycle();
  assert.equal(a.hook.saveFailed, false);
  assert.equal(completed.length, 1);
  const durable = JSON.parse(h.storage.get(focusStorageKey('guest'))!);
  assert.equal(durable.session, null);
  assert.equal(durable.history[0].id, completed[0].id);
});

test('reset pressed at the deadline keeps the completed full block', async (t) => {
  const h = harness();
  t.after(h.close);
  const completed: Completion[] = [];
  const a = await h.mount('guest', (session) => completed.push(session));
  await act(async () => { await a.hook.start('Mission'); });
  h.advance(FOCUS_SECONDS * 1000);
  await act(async () => { await a.hook.reset(); });
  assert.equal(a.hook.session, null);
  assert.equal(a.hook.history.length, 1);
  assert.equal(completed.length, 1);
  assert.equal(completed[0].fullBlock, true);
});

test('two mounted instances serialize elapsed-session completion through the shared lock', async (t) => {
  const h = harness();
  t.after(h.close);
  const completed: Completion[] = [];
  const a = await h.mount('guest', (session) => completed.push(session));
  await act(async () => { await a.hook.start('Mission'); });
  const b = await h.mount('guest', (session) => completed.push(session));
  assert.equal(a.hook.session?.id, b.hook.session?.id);
  h.advance(FOCUS_SECONDS * 1000);
  // Both listeners observe the same lifecycle turn. The harness deliberately
  // does not send a storage event: each hook must read under the shared lock.
  await h.lifecycle();
  assert.equal(completed.length, 1);
  assert.equal(a.hook.history[0].id, completed[0].id);
  assert.equal(b.hook.history[0].id, completed[0].id);
});
