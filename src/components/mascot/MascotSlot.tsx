import React, { Suspense, lazy } from 'react';
import { MASCOT_COPY_VISIBLE } from '../../lib/copyGates';
import type { LighthouseState } from './lighthouse/palette';

// Import the component file, not the barrel, so Vite emits a separate chunk.
const LighthouseMascot = lazy(() => import('./lighthouse/LighthouseMascot'));

const APPROVED_TITLE = 'Lumen, the Focus Advantage lighthouse';

export type MascotSlotProps = {
  state: LighthouseState;
  size: number;
  className?: string;
  onCelebrateEnd?: () => void;
};

/** Reserved-size lazy mount. Accessible name stays empty until copy gates pass. */
export const MascotSlot: React.FC<MascotSlotProps> = ({ state, size, className, onCelebrateEnd }) => {
  const title = MASCOT_COPY_VISIBLE ? APPROVED_TITLE : '';
  return (
    <div
      className={className}
      style={{ width: size, height: size, flex: 'none' }}
      aria-hidden={title ? undefined : true}
    >
      <Suspense fallback={<div style={{ width: size, height: size }} aria-hidden />}>
        <LighthouseMascot
          state={state}
          size={size}
          title={title}
          showRing={false}
          onCelebrateEnd={onCelebrateEnd}
        />
      </Suspense>
    </div>
  );
};

export default MascotSlot;
