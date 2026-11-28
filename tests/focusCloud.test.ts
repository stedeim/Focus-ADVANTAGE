import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import { useFocusCloud } from '../src/hooks/useFocusCloud';
import { emptyFocusState, startFocus, reconcileFocus, parseFocusState, FOCUS_SECONDS, HISTORY_LIMIT, mergeFocusHistory } from '../src/lib/focusSession';

test('pending uploads survive restart and are not evicted by the visible history limit', () => {
  let state = emptyFocusState();
  for (let i = 0; i < HISTORY_LIMIT + 5; i++) {
    const now = i * FOCUS_SECONDS * 1000;
    state = reconcileFocus(startFocus(state, now, `id-${i}`, 'Local fixture'), now + FOCUS_SECONDS * 1000).state;
  }
  const restored = parseFocusState(JSON.stringify(state));
  assert.equal(restored.history.length, HISTORY_LIMIT);
  assert.equal(restored.pendingCloud?.length, HISTORY_LIMIT + 5);
});

test('cloud history merges by id without replacing local pending state or active timer', () => {
  const state = startFocus(emptyFocusState(), 1, 'active', 'Private local task');
  const row = { id: 'remote', mission: 'Fixture', durationSeconds: 60, completedAt: 100, fullBlock: false };
  const merged = mergeFocusHistory(state, [row, row]);
  assert.equal(merged.history.length, 1);
  assert.deepEqual(merged.session, state.session);
  assert.deepEqual(merged.pendingCloud, []);
});

test('failed uploads retry and a late response cannot acknowledge another account', async () => {
  const originals = new Map<string, PropertyDescriptor | undefined>();
  const set = (key: string, value: unknown) => {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  };
  const target = new EventTarget();
  set('IS_REACT_ACT_ENVIRONMENT', true);
  set('window', Object.assign(target, { setInterval: () => 1, clearInterval: () => undefined }));
  set('document', new EventTarget());
  const pending = { id: 'a-session', mission: 'Fixture', durationSeconds: 30, completedAt: 100, fullBlock: false };
  const acknowledgements: string[] = [];
  let allowSave = false;
  let uploadAttempts = 0;
  const resolvers: ((value: boolean) => void)[] = [];
  const api = { load: async () => [], save: async () => {
    uploadAttempts += 1;
    if (!allowSave) return false;
    return new Promise<boolean>((resolve) => { resolvers.push(resolve); });
  } };
  const focus = { saveFailed: true, pendingCloud: [pending], mergeHistory: async () => undefined,
    acknowledgeCloud: async (id: string) => { acknowledgements.push(id); } } as unknown as Parameters<typeof useFocusCloud>[2];
  let view: ReturnType<typeof useFocusCloud>;
  function Harness({ id }: { id: string }) { view = useFocusCloud(id, `user:${id}`, focus, api); return null; }
  let root: ReturnType<typeof create> | undefined;
  try {
    await act(async () => { root = create(createElement(Harness, { id: 'a' })); });
    assert.equal(view!.failed, true);
    assert.equal(uploadAttempts, 0, 'Do not upload an undurable local completion');
    focus.saveFailed = false;
    await act(async () => { view!.retry(); });
    assert.equal(uploadAttempts, 1);
    assert.equal(acknowledgements.length, 0);
    allowSave = true;
    await act(async () => { view!.retry(); });
    assert.equal(resolvers.length, 1);
    await act(async () => { root!.update(createElement(Harness, { id: 'b' })); });
    // The old A request must never acknowledge records in B's active view.
    await act(async () => { resolvers[0](true); });
    assert.equal(acknowledgements.length, 0);
    await act(async () => { resolvers[1](true); });
    assert.equal(acknowledgements.length, 1);
  } finally {
    if (root) await act(async () => root!.unmount());
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
