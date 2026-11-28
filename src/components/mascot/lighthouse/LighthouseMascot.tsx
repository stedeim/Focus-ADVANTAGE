// In-app Lumen for the Focus Advantage app (React 19 + Vite + Capacitor + motion).
// No Remotion at runtime. Animates only transform, opacity and strokeDashoffset.
// Honors reduced motion (motion's useReducedMotion covers prefers-reduced-motion),
// freezes when off-screen or when the app is backgrounded.
// Load it lazily:  const LighthouseMascot = React.lazy(() => import('./mascot/LighthouseMascot'));
import * as React from 'react';
import { motion, useInView, useReducedMotion, type Transition } from 'motion/react';
import { PULSE_SECONDS, type LighthouseState } from './palette';
import {
  VIEWBOX, RING_R, RING_LEN, Defs, Fog, Beam, Halo, Tower, EyesOpen, EyesClosed, Smile, Moon, Celebration, RingTrack,
} from './LighthouseParts';
import { LighthouseShape } from './LighthouseShape';
import { LIGHTHOUSE_PALETTE as P } from './palette';

export interface LighthouseMascotProps {
  /** Coarse state derived from app state. Never feed per-second timer ticks here. */
  state: LighthouseState;
  /** CSS px. <= 40 renders the static compact badge. Default 120. */
  size?: number;
  /** 0..1, only used when showRing is true (FocusTimer already has its own ring, so default false). */
  progress?: number;
  showRing?: boolean;
  /** Force a static pose (in addition to the OS setting). */
  reducedMotion?: boolean;
  className?: string;
  title?: string;
  /** Fires once ~1.6 s after state becomes 'celebrate'. Parent should then switch state back. */
  onCelebrateEnd?: () => void;
}

const loop = (duration: number): Transition => ({ duration, ease: 'easeInOut', repeat: Infinity });
const still: Transition = { duration: 0.4, ease: 'easeOut' };
const CELEBRATE_SECONDS = 1.6;

function usePageVisible(): boolean {
  const [visible, setVisible] = React.useState(
    typeof document === 'undefined' ? true : document.visibilityState !== 'hidden',
  );
  React.useEffect(() => {
    if (typeof document === 'undefined') return;
    const on = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  return visible;
}

export const LighthouseMascot: React.FC<LighthouseMascotProps> = ({
  state,
  size = 120,
  progress = 0,
  showRing = false,
  reducedMotion = false,
  className,
  title = '',
  onCelebrateEnd,
}) => {
  const ref = React.useRef<SVGSVGElement>(null);
  const osReduced = useReducedMotion();
  const inView = useInView(ref, { amount: 0.1 });
  const pageVisible = usePageVisible();
  const uid = React.useId().replace(/:/g, '');
  const towerId = `lm-tower-${uid}`;
  const beamId = `lm-beam-${uid}`;

  const reduced = reducedMotion || !!osReduced;
  const animated = !reduced && inView && pageVisible;

  // Celebrate end callback (also in reduced motion, so the parent always gets it back).
  const endRef = React.useRef(onCelebrateEnd);
  endRef.current = onCelebrateEnd;
  React.useEffect(() => {
    if (state !== 'celebrate') return;
    const t = window.setTimeout(() => endRef.current?.(), CELEBRATE_SECONDS * 1000);
    return () => window.clearTimeout(t);
  }, [state]);

  if (size <= 40) {
    return <LighthouseShape compact size={size} title={title} className={className} />;
  }

  const sleeping = state === 'break';
  const ringValue = Math.min(1, Math.max(0, progress));

  // Targets per state. Arrays = looping keyframes (only when animated).
  const beam = (() => {
    if (state === 'focus') return { rotate: 0, opacity: 1 };
    if (state === 'paused') return { rotate: 0, opacity: 0.5 };
    if (state === 'break') return { rotate: 0, opacity: 0.25 };
    if (state === 'celebrate') return { rotate: 0, opacity: animated ? [1, 0.3, 1, 0.3, 1] : 1 };
    return animated ? { rotate: [-6, 6, -6], opacity: [0.7, 1, 0.7] } : { rotate: 0, opacity: 0.9 };
  })();
  const beamT: Transition =
    state === 'idle' && animated ? loop(PULSE_SECONDS) : state === 'celebrate' && animated ? { duration: 0.8 } : still;

  const halo = (() => {
    if (state === 'focus' || state === 'celebrate') return { scale: 1.1, opacity: 1 };
    if (state === 'paused') return { scale: 1, opacity: 0.5 };
    if (state === 'break') return animated ? { scale: [0.9, 1, 0.9], opacity: [0.3, 0.5, 0.3] } : { scale: 0.95, opacity: 0.4 };
    return animated ? { scale: [0.9, 1.1, 0.9], opacity: [0.6, 1, 0.6] } : { scale: 1, opacity: 0.8 };
  })();
  const haloT: Transition =
    animated && state === 'idle' ? { ...loop(PULSE_SECONDS), delay: PULSE_SECONDS / 4 } : animated && state === 'break' ? loop(6) : still;

  const bob = animated && state === 'idle' ? { y: [-1.5, 1.5, -1.5] } : animated && state === 'break' ? { y: [-1, 1, -1] } : { y: 0 };
  const bobT: Transition = animated && state === 'idle' ? loop(PULSE_SECONDS / 2) : animated && state === 'break' ? loop(6) : still;

  const eyes =
    state === 'focus'
      ? { scaleY: 0.6 }
      : animated && state === 'idle'
        ? { scaleY: [1, 1, 0.1, 1] }
        : { scaleY: 1 };
  const eyesT: Transition =
    animated && state === 'idle' ? { duration: 4, times: [0, 0.92, 0.96, 1], repeat: Infinity } : still;

  const fog =
    state === 'focus' || state === 'celebrate'
      ? { x: 0, opacity: 0.5 }
      : animated && (state === 'idle' || state === 'break')
        ? { x: [0, state === 'break' ? 15 : 10, 0], opacity: 1 }
        : { x: 0, opacity: 1 };
  const fogT: Transition = animated && (state === 'idle' || state === 'break') ? loop(state === 'break' ? 6 : 12) : still;

  const party =
    state === 'celebrate'
      ? animated
        ? { scale: [0.7, 1.05, 1, 1], opacity: [0, 1, 1, 0] }
        : { scale: 1, opacity: 1 }
      : { scale: 0.7, opacity: 0 };
  const partyT: Transition =
    state === 'celebrate' && animated ? { duration: CELEBRATE_SECONDS, times: [0, 0.25, 0.75, 1] } : { duration: 0 };

  return (
    <svg
      ref={ref}
      width={size}
      height={size}
      viewBox={VIEWBOX}
      role={title ? 'img' : 'presentation'}
      aria-label={title || undefined}
      aria-hidden={title ? undefined : true}
      className={className}
    >
      {title ? <title>{title}</title> : null}
      <Defs towerId={towerId} beamId={beamId} />
      <motion.g initial={false} animate={fog} transition={fogT}>
        <Fog />
      </motion.g>
      <motion.g initial={false} animate={bob} transition={bobT}>
        <motion.g initial={false} animate={beam} transition={beamT}>
          <Beam beamId={beamId} />
        </motion.g>
        <motion.g initial={false} animate={halo} transition={haloT}>
          <Halo />
        </motion.g>
        <Tower towerId={towerId} />
        {sleeping ? (
          <EyesClosed />
        ) : (
          <motion.g initial={false} animate={eyes} transition={eyesT}>
            <EyesOpen />
          </motion.g>
        )}
        <Smile />
      </motion.g>
      <motion.g initial={false} animate={{ opacity: sleeping ? 1 : 0 }} transition={still}>
        <Moon />
      </motion.g>
      {showRing && (
        <>
          <RingTrack />
          <motion.circle
            cx="100" cy="100" r={RING_R} fill="none" stroke={P.neonBlue} strokeWidth="4" strokeLinecap="round"
            strokeDasharray={RING_LEN} transform="rotate(-90 100 100)"
            initial={false}
            animate={{ strokeDashoffset: RING_LEN * (1 - ringValue) }}
            transition={reduced ? { duration: 0 } : { duration: 0.6, ease: 'easeOut' }}
          />
        </>
      )}
      <motion.g initial={false} animate={party} transition={partyT}>
        <Celebration />
      </motion.g>
    </svg>
  );
};

export default LighthouseMascot;
