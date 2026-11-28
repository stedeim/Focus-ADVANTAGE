import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FOCUS_SECONDS, HISTORY_LIMIT, createFocusId, emptyFocusState, finishFocus, focusStorageKey,
  parseFocusState, pauseFocus, reconcileFocus, remainingMilliseconds, resetFocus, startFocus,
} from '../src/lib/focusSession.ts';

const start = (now = 1_000_000) => startFocus(emptyFocusState(), now, 'session-1', 'Write the proposal');

test('starts one 25-minute deadline and captures the mission', () => {
  const state = start();
  assert.equal(state.session?.endsAt, 2_500_000);
  assert.equal(state.session?.mission, 'Write the proposal');
  assert.equal(remainingMilliseconds(state.session!, 1_000_000), FOCUS_SECONDS * 1000);
});

test('delayed ticks use elapsed wall time, not callback count', () => {
  const state = start();
  assert.equal(remainingMilliseconds(state.session!, 1_600_000), 900_000);
});

test('repeated start cannot replace a running timer or its mission', () => {
  const state = start();
  assert.equal(startFocus(state, 1_050_000, 'second', 'Wrong mission'), state);
});

test('pause freezes precise remaining time; long pauses do not consume focus', () => {
  const state = pauseFocus(start(), 1_070_123).state;
  assert.equal(state.session?.endsAt, null);
  assert.equal(remainingMilliseconds(state.session!, 3_000_000), 1_429_877);
});

test('resume keeps the same id/mission and excludes paused time', () => {
  const paused = pauseFocus(start(), 1_070_123).state;
  const resumed = startFocus(paused, 5_000_000, 'new-id', 'New mission');
  assert.equal(resumed.session?.endsAt, 6_429_877);
  assert.equal(resumed.session?.id, 'session-1');
  assert.equal(resumed.session?.mission, 'Write the proposal');
});

test('refresh serialization preserves a running deadline', () => {
  const restored = parseFocusState(JSON.stringify(start()));
  assert.equal(remainingMilliseconds(restored.session!, 1_200_000), 1_300_000);
});

test('refresh serialization preserves a paused timer', () => {
  const paused = pauseFocus(start(), 1_060_000).state;
  const restored = parseFocusState(JSON.stringify(paused));
  assert.equal(remainingMilliseconds(restored.session!, 9_000_000), 1_440_000);
});

test('background/sleep completion records exact deadline once', () => {
  const result = reconcileFocus(start(), 6_000_000);
  assert.equal(result.completed?.durationSeconds, 1500);
  assert.equal(result.completed?.completedAt, 2_500_000);
  assert.equal(result.completed?.fullBlock, true);
  assert.equal(result.state.session, null);
  const repeated = reconcileFocus(result.state, 7_000_000);
  assert.equal(repeated.completed, undefined);
  assert.equal(repeated.state.history.length, 1);
});

test('reload after completion does not fire completion again', () => {
  const saved = reconcileFocus(start(), 3_000_000).state;
  const restored = parseFocusState(JSON.stringify(saved));
  assert.equal(reconcileFocus(restored, 4_000_000).completed, undefined);
  assert.equal(restored.history.length, 1);
});

test('pause after the deadline completes instead of freezing at zero', () => {
  assert.equal(pauseFocus(start(), 2_500_001).completed?.fullBlock, true);
});

test('early finish records actual active time and cannot double-count', () => {
  const paused = pauseFocus(start(), 1_075_500).state;
  const result = finishFocus(paused, 7_000_000);
  assert.equal(result.completed?.durationSeconds, 75);
  assert.equal(result.completed?.fullBlock, false);
  assert.equal(finishFocus(result.state, 7_000_001).completed, undefined);
});

test('zero-time finish does not create a completed session', () => {
  assert.equal(finishFocus(start(), 1_000_500).completed, undefined);
  assert.equal(finishFocus(emptyFocusState(), 1_000_000).completed, undefined);
});

test('reset discards only active timer and retains completed history', () => {
  const completed = reconcileFocus(start(), 2_500_001).state;
  const state = startFocus(completed, 3_000_000, 'session-2', 'Second task');
  assert.deepEqual(resetFocus(state), completed);
});

test('history is bounded and duplicate ids cannot be completed twice', () => {
  let state = emptyFocusState();
  for (let i = 0; i < HISTORY_LIMIT + 5; i++) {
    state = reconcileFocus(startFocus(state, 1_000_000, `id-${i}`, 'Task'), 3_000_000).state;
  }
  assert.equal(state.history.length, HISTORY_LIMIT);
  const duplicate = reconcileFocus(startFocus(state, 4_000_000, 'id-54', 'Task'), 6_000_000);
  assert.equal(duplicate.completed, undefined);
  assert.equal(duplicate.state.history.length, HISTORY_LIMIT);
});

test('guest and distinct signed-in accounts have separate storage namespaces', () => {
  const keys = ['guest', 'user:alice', 'user:bob'].map(focusStorageKey);
  assert.equal(new Set(keys).size, 3);
});

test('malformed local data falls back safely and impossible timestamps are rejected', () => {
  for (const value of [null, 'broken', 'null', '{}', '{"history":null}']) {
    assert.deepEqual(parseFocusState(value), emptyFocusState());
  }
  const state = start();
  state.session!.endsAt = 9e15;
  assert.equal(parseFocusState(JSON.stringify(state)).session, null);
});

test('backward clock movement cannot increase remaining time past the saved allowance', () => {
  assert.equal(remainingMilliseconds(start().session!, 500_000), FOCUS_SECONDS * 1000);
});


test('UUID fallback supports WebViews without randomUUID', () => {
  const id = createFocusId({ getRandomValues: (bytes) => { bytes.fill(17); return bytes; } });
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});
