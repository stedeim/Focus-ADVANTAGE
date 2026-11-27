/**
 * Customer-facing mascot and gamification strings stay off-screen until they
 * pass stop-slop, brand voice, Claude ≥9, and HWS ≥85. Keep this flag false
 * until that review is done. The store and mounts still run.
 */
export const COPY_GATES_PASSED = false;
export const MASCOT_COPY_VISIBLE = COPY_GATES_PASSED;
export const GAMIFICATION_COPY_VISIBLE = COPY_GATES_PASSED;

export type WaitingString = {
  id: string;
  text: string;
  where: string;
};

/** Approved wording from APPROVED-STRINGS.md. Do not show until COPY_GATES_PASSED is true. */
export const APPROVED_STRINGS = {
  'mascot.title': 'Lumen, the Focus Advantage lighthouse',
  'mascot.endCard': 'Lumen\nThe Focus Advantage',
  'gam.label.daysKept': 'Days Kept',
  'gam.label.weeklyRhythm': 'Weekly Rhythm',
  'gam.label.level': 'Level',
  'gam.level.1': 'First Light',
  'gam.level.2': 'Anchored',
  'gam.level.3': 'Protected Hours',
  'gam.level.4': 'Steady Rhythm',
  'gam.level.5': 'Week by Design',
  'gam.level.6': 'True North',
  'gam.copy.dayKept': 'Day kept. Your total grew by one.',
  'gam.copy.dayMissed': 'Yesterday went another way. What would fit today?',
  'gam.copy.levelUp': 'You reached {levelName}, level\u00A0{levelNumber}.',
  'gam.copy.reviewDone': 'Weekly review done. Your plan is here whenever you need it.',
  'gam.copy.capReached': 'Today\'s {xpCap}\u00A0points are in. Anything more still goes in your log.',
  'gam.copy.comeback': 'Welcome back. Your Days\u00A0Kept and level are where you left them.',
  'gam.break.prompt': 'Block done. Take a short break away from your screen.',
  'gam.nudge.phone': 'Tonight, try charging your phone outside the bedroom.',
  'gam.challenge.1': 'Phone\u2011Free First Hour',
  'gam.challenge.2': 'One Thing Week',
  'gam.challenge.3': 'Two Focus Blocks',
  'gam.challenge.4': 'Move a Block, Keep It',
  'gam.challenge.5': 'Recovery Breaks',
  'gam.challenge.6': 'Steady Wake Time',
  'gam.challenge.7': 'Plan the Night Before',
  'gam.challenge.8': 'Four Weekly Reviews',
  'gam.reward.dawn': 'Dawn',
  'gam.reward.writingHut': 'Writing Hut',
  'gam.reward.windowLight': 'Window Light',
  'gam.reward.quietRoom': 'Quiet Room',
  'gam.reward.rain': 'Rain',
  'gam.reward.morningBirds': 'Morning Birds',
  'gam.reward.library': 'Library',
  'gam.badge.cleanReset': 'Clean Reset',
  'gam.badge.66': '66\u00A0Days Kept',
  'gam.badge.gracefulNo': 'Graceful No',
  'gam.badge.quarterly': 'First Quarterly Review',
  'gam.pose.dawnBeam': 'Dawn Beam',
  'gam.pose.clearHorizon': 'Clear Horizon',
  // Key kept as harborLights for code compatibility; the user-facing text is 'Lights Ashore'.
  'gam.pose.harborLights': 'Lights Ashore',
  'gam.pose.logbook': 'Logbook',
  'gam.pose.nightWatch': 'Night Watch',
  'gam.control.restDay': 'Rest day',
  'gam.control.lifeHappens': 'Life Happens pass',
} as const;

/** Inventory of wording that exists in source or GAMIFICATION.md but must not render yet. */
export const STRINGS_WAITING_ON_COPY_GATES: WaitingString[] = [
  { id: 'mascot.title', text: APPROVED_STRINGS['mascot.title'], where: 'Mascot accessible name (LighthouseMascot title)' },
  { id: 'mascot.endCard', text: APPROVED_STRINGS['mascot.endCard'], where: 'Remotion end-card; not mounted in the app' },
  { id: 'gam.label.daysKept', text: APPROVED_STRINGS['gam.label.daysKept'], where: 'Dashboard slot label' },
  { id: 'gam.label.weeklyRhythm', text: APPROVED_STRINGS['gam.label.weeklyRhythm'], where: 'Dashboard slot label' },
  { id: 'gam.label.level', text: APPROVED_STRINGS['gam.label.level'], where: 'Dashboard read-only level label' },
  { id: 'gam.level.1', text: APPROVED_STRINGS['gam.level.1'], where: 'Level 1 name' },
  { id: 'gam.level.2', text: APPROVED_STRINGS['gam.level.2'], where: 'Level 2 name' },
  { id: 'gam.level.3', text: APPROVED_STRINGS['gam.level.3'], where: 'Level 3 name' },
  { id: 'gam.level.4', text: APPROVED_STRINGS['gam.level.4'], where: 'Level 4 name' },
  { id: 'gam.level.5', text: APPROVED_STRINGS['gam.level.5'], where: 'Level 5 name' },
  { id: 'gam.level.6', text: APPROVED_STRINGS['gam.level.6'], where: 'Level 6 name' },
  { id: 'gam.copy.dayKept', text: APPROVED_STRINGS['gam.copy.dayKept'], where: 'GAMIFICATION.md section 7' },
  { id: 'gam.copy.dayMissed', text: APPROVED_STRINGS['gam.copy.dayMissed'], where: 'GAMIFICATION.md section 7' },
  { id: 'gam.copy.levelUp', text: APPROVED_STRINGS['gam.copy.levelUp'], where: 'GAMIFICATION.md section 7 (example uses level 3)' },
  { id: 'gam.copy.reviewDone', text: APPROVED_STRINGS['gam.copy.reviewDone'], where: 'GAMIFICATION.md section 7' },
  { id: 'gam.copy.capReached', text: APPROVED_STRINGS['gam.copy.capReached'], where: 'GAMIFICATION.md section 7' },
  { id: 'gam.copy.comeback', text: APPROVED_STRINGS['gam.copy.comeback'], where: 'GAMIFICATION.md section 7' },
  { id: 'gam.break.prompt', text: APPROVED_STRINGS['gam.break.prompt'], where: 'Recovery-break offer after a full block (not shown; timer UI unchanged)' },
  { id: 'gam.nudge.phone', text: APPROVED_STRINGS['gam.nudge.phone'], where: 'Evening prompt for Phone-Free First Hour / quiet first hour' },
  { id: 'gam.challenge.1', text: APPROVED_STRINGS['gam.challenge.1'], where: 'Challenge name (challenges are later, not opted-in in this pass)' },
  { id: 'gam.challenge.2', text: APPROVED_STRINGS['gam.challenge.2'], where: 'Challenge name' },
  { id: 'gam.challenge.3', text: APPROVED_STRINGS['gam.challenge.3'], where: 'Challenge name' },
  { id: 'gam.challenge.4', text: APPROVED_STRINGS['gam.challenge.4'], where: 'Challenge name' },
  { id: 'gam.challenge.5', text: APPROVED_STRINGS['gam.challenge.5'], where: 'Challenge name' },
  { id: 'gam.challenge.6', text: APPROVED_STRINGS['gam.challenge.6'], where: 'Challenge name' },
  { id: 'gam.challenge.7', text: APPROVED_STRINGS['gam.challenge.7'], where: 'Challenge name' },
  { id: 'gam.challenge.8', text: APPROVED_STRINGS['gam.challenge.8'], where: 'Challenge name' },
  { id: 'gam.reward.dawn', text: APPROVED_STRINGS['gam.reward.dawn'], where: 'Theme unlock name' },
  { id: 'gam.reward.writingHut', text: APPROVED_STRINGS['gam.reward.writingHut'], where: 'Theme unlock name' },
  { id: 'gam.reward.windowLight', text: APPROVED_STRINGS['gam.reward.windowLight'], where: 'Theme unlock name' },
  { id: 'gam.reward.quietRoom', text: APPROVED_STRINGS['gam.reward.quietRoom'], where: 'Soundscape name' },
  { id: 'gam.reward.rain', text: APPROVED_STRINGS['gam.reward.rain'], where: 'Soundscape name' },
  { id: 'gam.reward.morningBirds', text: APPROVED_STRINGS['gam.reward.morningBirds'], where: 'Soundscape name' },
  { id: 'gam.reward.library', text: APPROVED_STRINGS['gam.reward.library'], where: 'Soundscape name' },
  { id: 'gam.badge.cleanReset', text: APPROVED_STRINGS['gam.badge.cleanReset'], where: 'Badge name' },
  { id: 'gam.badge.66', text: APPROVED_STRINGS['gam.badge.66'], where: 'Badge name' },
  { id: 'gam.badge.gracefulNo', text: APPROVED_STRINGS['gam.badge.gracefulNo'], where: 'Badge name' },
  { id: 'gam.badge.quarterly', text: APPROVED_STRINGS['gam.badge.quarterly'], where: 'Badge name' },
  { id: 'gam.pose.dawnBeam', text: APPROVED_STRINGS['gam.pose.dawnBeam'], where: 'Unlockable mascot pose name' },
  { id: 'gam.pose.clearHorizon', text: APPROVED_STRINGS['gam.pose.clearHorizon'], where: 'Unlockable mascot pose name' },
  { id: 'gam.pose.harborLights', text: APPROVED_STRINGS['gam.pose.harborLights'], where: 'Unlockable mascot pose name' },
  { id: 'gam.pose.logbook', text: APPROVED_STRINGS['gam.pose.logbook'], where: 'Unlockable mascot pose name' },
  { id: 'gam.pose.nightWatch', text: APPROVED_STRINGS['gam.pose.nightWatch'], where: 'Unlockable mascot pose name' },
  { id: 'gam.control.restDay', text: APPROVED_STRINGS['gam.control.restDay'], where: 'Dashboard/Planner rest-day toggle (not shown yet)' },
  { id: 'gam.control.lifeHappens', text: APPROVED_STRINGS['gam.control.lifeHappens'], where: 'Weekly pass control (not shown yet)' },
];
