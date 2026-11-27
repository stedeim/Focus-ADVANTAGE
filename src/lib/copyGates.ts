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

/** Inventory of wording that exists in source or GAMIFICATION.md but must not render yet. */
export const STRINGS_WAITING_ON_COPY_GATES: WaitingString[] = [
  { id: 'mascot.title', text: 'Lumen, the Focus Advantage lighthouse', where: 'Mascot accessible name (LighthouseMascot title)' },
  { id: 'mascot.endCard', text: 'Lumen / The Focus Advantage', where: 'Remotion end-card; not mounted in the app' },
  { id: 'gam.label.daysKept', text: 'Days Kept', where: 'Dashboard slot label' },
  { id: 'gam.label.weeklyRhythm', text: 'Weekly Rhythm', where: 'Dashboard slot label' },
  { id: 'gam.label.level', text: 'Level', where: 'Dashboard read-only level label' },
  { id: 'gam.level.1', text: 'First Light', where: 'Level 1 name' },
  { id: 'gam.level.2', text: 'Anchored', where: 'Level 2 name' },
  { id: 'gam.level.3', text: 'Protected Hours', where: 'Level 3 name' },
  { id: 'gam.level.4', text: 'Steady Rhythm', where: 'Level 4 name' },
  { id: 'gam.level.5', text: 'Week Architect', where: 'Level 5 name' },
  { id: 'gam.level.6', text: 'Self-Author', where: 'Level 6 name' },
  { id: 'gam.copy.dayKept', text: 'Day kept. Your one thing got the first move today.', where: 'GAMIFICATION.md section 7' },
  { id: 'gam.copy.dayMissed', text: 'Yesterday went another way. That is data, not a verdict. Today is still open.', where: 'GAMIFICATION.md section 7' },
  { id: 'gam.copy.levelUp', text: 'You reached Protected Hours. Your deep work blocks are holding.', where: 'GAMIFICATION.md section 7 (example uses level 3)' },
  { id: 'gam.copy.reviewDone', text: 'Review complete. Next week has a shape, and your weekly advance has a home.', where: 'GAMIFICATION.md section 7' },
  { id: 'gam.copy.capReached', text: 'That is today\'s XP. More work is logged, not scored. Rest is part of the work.', where: 'GAMIFICATION.md section 7' },
  { id: 'gam.copy.comeback', text: 'Welcome back. Your Days Kept and level are where you left them. Start with one small move.', where: 'GAMIFICATION.md section 7' },
  { id: 'gam.break.prompt', text: 'step away from your screen entirely', where: 'Recovery-break offer after a full block (not shown; timer UI unchanged)' },
  { id: 'gam.nudge.phone', text: 'Charge your phone outside the bedroom', where: 'Evening prompt for Phone-Free First Hour / quiet first hour' },
  { id: 'gam.challenge.1', text: 'Phone-Free First Hour', where: 'Challenge name (challenges are later, not opted-in in this pass)' },
  { id: 'gam.challenge.2', text: 'One Thing Week', where: 'Challenge name' },
  { id: 'gam.challenge.3', text: 'Two Sessions', where: 'Challenge name' },
  { id: 'gam.challenge.4', text: 'Move It, Don\'t Lose It', where: 'Challenge name' },
  { id: 'gam.challenge.5', text: 'Real Breaks', where: 'Challenge name' },
  { id: 'gam.challenge.6', text: 'Steady Wake Time', where: 'Challenge name' },
  { id: 'gam.challenge.7', text: 'Evening Pre-Commit', where: 'Challenge name' },
  { id: 'gam.challenge.8', text: 'Four Reviews', where: 'Challenge name' },
  { id: 'gam.reward.dawn', text: 'Dawn', where: 'Theme unlock name' },
  { id: 'gam.reward.writingHut', text: 'Writing Hut', where: 'Theme unlock name' },
  { id: 'gam.reward.windowLight', text: 'Window Light', where: 'Theme unlock name' },
  { id: 'gam.reward.quietRoom', text: 'Quiet Room', where: 'Soundscape name' },
  { id: 'gam.reward.rain', text: 'Rain', where: 'Soundscape name' },
  { id: 'gam.reward.morningBirds', text: 'Morning Birds', where: 'Soundscape name' },
  { id: 'gam.reward.library', text: 'Library', where: 'Soundscape name' },
  { id: 'gam.badge.cleanReset', text: 'Clean Reset', where: 'Badge name' },
  { id: 'gam.badge.66', text: '66 Days Kept', where: 'Badge name' },
  { id: 'gam.badge.gracefulNo', text: 'Graceful No', where: 'Badge name' },
  { id: 'gam.badge.quarterly', text: 'First Quarterly Review', where: 'Badge name' },
  { id: 'gam.pose.dawnBeam', text: 'Dawn beam', where: 'Unlockable mascot pose name' },
  { id: 'gam.pose.clearHorizon', text: 'Clear horizon', where: 'Unlockable mascot pose name' },
  { id: 'gam.pose.harborLights', text: 'Harbor lights', where: 'Unlockable mascot pose name' },
  { id: 'gam.pose.logbook', text: 'Logbook', where: 'Unlockable mascot pose name' },
  { id: 'gam.pose.nightWatch', text: 'Night watch', where: 'Unlockable mascot pose name' },
  { id: 'gam.control.restDay', text: 'Rest day', where: 'Dashboard/Planner rest-day toggle (not shown yet)' },
  { id: 'gam.control.lifeHappens', text: 'Life Happens pass', where: 'Weekly pass control (not shown yet)' },
];
