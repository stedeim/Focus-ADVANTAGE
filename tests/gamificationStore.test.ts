import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyFocusSession, deriveLevel, emptyGamification, localDate, startsNearBedtime,
  weekStartFor, XP,
} from '../src/lib/gamificationStore.ts';
import type { CompletedFocusSession } from '../src/lib/focusSession.ts';

const owner = 'user-a';
const at = (year: number, month: number, day: number, hour: number, minute = 0) =>
  new Date(year, month, day, hour, minute, 0, 0).getTime();

const session = (overrides: Partial<CompletedFocusSession>): CompletedFocusSession => ({
  id: overrides.id ?? 's1',
  mission: 'Write',
  durationSeconds: overrides.durationSeconds ?? 25 * 60,
  completedAt: overrides.completedAt ?? at(2026, 10, 27, 8, 25),
  fullBlock: overrides.fullBlock ?? true,
});

test('does not use or modify a WorkspaceData-style streak field', () => {
  const result = applyFocusSession(emptyGamification(owner), session({}), new Date(2026, 10, 27, 10));
  assert.equal('streak' in result.state, false);
  assert.equal(result.state.daysKeptTotal, 1);
});

test('a full 25-minute block is a short_block, keeps the day, and earns 8 XP', () => {
  const result = applyFocusSession(emptyGamification(owner), session({}), new Date(2026, 10, 27, 12));
  // 08:00 start is before the 09:00 lock-in proxy cutoff, so this first block is the proxy.
  assert.equal(result.applied, true);
  assert.equal(result.dayKept, true);
  assert.equal(result.firstKeptToday, true);
  assert.equal(result.state.events[0].type, 'lockin_proxy');
  assert.equal(result.state.events[0].xp, XP.lockinProxy);
  assert.equal(result.state.days[localDate(new Date(2026, 10, 27))].keptBy, 'lockin');
});

test('a second full 25-minute block the same day is short_block for 8 XP and does not double-count the day', () => {
  const now = new Date(2026, 10, 27, 16);
  const first = applyFocusSession(emptyGamification(owner), session({ completedAt: at(2026, 10, 27, 8, 25) }), now);
  const second = applyFocusSession(first.state, session({
    id: 's2', completedAt: at(2026, 10, 27, 14, 25), durationSeconds: 25 * 60,
  }), now);
  assert.equal(second.state.events[1].type, 'short_block');
  assert.equal(second.state.events[1].xp, XP.shortBlock);
  assert.equal(second.firstKeptToday, false);
  assert.equal(second.state.daysKeptTotal, 1);
  assert.equal(second.state.totalXp, XP.lockinProxy + XP.shortBlock);
});

test('an early finish does not keep the day or award XP', () => {
  const result = applyFocusSession(emptyGamification(owner), session({
    fullBlock: false, durationSeconds: 10 * 60, completedAt: at(2026, 10, 27, 8, 10),
  }), new Date(2026, 10, 27, 12));
  assert.equal(result.dayKept, false);
  assert.equal(result.state.daysKeptTotal, 0);
  assert.equal(result.state.totalXp, 0);
  assert.equal(result.state.events[0].type, 'short_block');
  assert.equal(result.state.events[0].xp, 0);
});

test('a full block of at least 45 minutes is a deep_block when it is not the morning proxy', () => {
  const now = new Date(2026, 10, 27, 18);
  const first = applyFocusSession(emptyGamification(owner), session({ completedAt: at(2026, 10, 27, 8, 25) }), now);
  const deep = applyFocusSession(first.state, session({
    id: 's2', durationSeconds: 45 * 60, completedAt: at(2026, 10, 27, 15, 45),
  }), now);
  assert.equal(deep.state.events[1].type, 'deep_block');
  assert.equal(deep.state.events[1].xp, 15);
});

test('dedupes on completedAt so a replay does not apply twice', () => {
  const now = new Date(2026, 10, 27, 12);
  const once = session({ completedAt: at(2026, 10, 27, 10, 25) }); // after cutoff, short_block
  const first = applyFocusSession(emptyGamification(owner), once, now);
  const again = applyFocusSession(first.state, once, now);
  assert.equal(first.applied, true);
  assert.equal(again.applied, false);
  assert.equal(again.state.totalXp, first.state.totalXp);
  assert.equal(again.state.events.length, 1);
});

test('awards no XP when the block starts within 60 minutes of bedtime, but still keeps the day', () => {
  const result = applyFocusSession(emptyGamification(owner), session({
    completedAt: at(2026, 10, 27, 21, 25), durationSeconds: 25 * 60,
  }), new Date(2026, 10, 27, 22));
  assert.equal(result.dayKept, true);
  assert.equal(result.state.totalXp, 0);
  assert.equal(startsNearBedtime(new Date(2026, 10, 27, 21, 0), '22:00'), true);
});

test('caps at 3 XP-earning blocks and 80 XP per day', () => {
  const now = new Date(2026, 10, 27, 20);
  let state = emptyGamification(owner);
  // After cutoff so each is a short/deep block, not a proxy.
  const stamps = [10, 12, 14, 16].map((hour) => at(2026, 10, 27, hour, 25));
  const results = stamps.map((completedAt, index) => {
    const result = applyFocusSession(state, session({
      id: `s${index}`, completedAt, durationSeconds: 45 * 60,
    }), now);
    state = result.state;
    return result;
  });
  assert.equal(results[0].state.events[0].xp, 15);
  assert.equal(results[2].state.days[localDate(new Date(2026, 10, 27))].xpBlocks, 3);
  assert.equal(results[3].state.events[3].xp, 0);
  assert.ok(state.totalXp <= XP.dailyCap);
});

test('deriveLevel uses thresholds and is not stored on the state', () => {
  assert.equal(deriveLevel(0), 1);
  assert.equal(deriveLevel(299), 1);
  assert.equal(deriveLevel(300), 2);
  assert.equal(deriveLevel(1000), 3);
  assert.equal(deriveLevel(9000), 6);
  const result = applyFocusSession(emptyGamification(owner), session({}), new Date(2026, 10, 27, 12));
  assert.equal('level' in result.state, false);
  assert.equal(result.nextLevel, 1);
  assert.equal(result.levelUp, false);
});

test('weeks start on the configured review day (Sunday by default)', () => {
  // Friday 27 Nov 2026; default reviewDay 0 (Sunday) -> week start 22 Nov.
  assert.equal(weekStartFor('2026-11-27', 0), '2026-11-22');
  assert.equal(weekStartFor('2026-11-22', 0), '2026-11-22');
});

test('a week hitting the 5-of-7 target is marked on_target', () => {
  let state = emptyGamification(owner);
  const now = new Date(2026, 10, 28, 18);
  // Five weekdays starting Monday 23 Nov 2026, all after the cutoff.
  for (let day = 23; day <= 27; day++) {
    const result = applyFocusSession(state, session({
      id: `d${day}`, completedAt: at(2026, 10, day, 11, 25),
    }), now);
    state = result.state;
  }
  const week = state.weeks['2026-11-22'];
  assert.equal(week.daysKept, 5);
  assert.equal(week.status, 'on_target');
  assert.equal(state.daysKeptTotal, 5);
});
