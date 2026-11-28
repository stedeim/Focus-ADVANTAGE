// Lumen the Lighthouse: Focus Advantage mascot palette.
// Neon blue on dark, sampled from the book cover; gold is reserved for celebrations.
export const LIGHTHOUSE_PALETTE = {
  bg: '#050B15',
  navy: '#0A192F',
  navyLight: '#112240',
  coverDeepBlue: '#04235F',
  neonBlue: '#38BDF8',
  electricBlue: '#246BD5',
  ice: '#BBE6F8',
  gold: '#EAB308',
  goldLight: '#FDE047',
  fogA: '#112240',
  fogB: '#1E3A5F',
} as const;

export type LighthouseState = 'idle' | 'focus' | 'paused' | 'break' | 'celebrate';

/** 9 s breathing cycle = one 90-minute block scaled 1:600 (90 min * 60 / 600 = 9 s). */
export const PULSE_SECONDS = 9;
