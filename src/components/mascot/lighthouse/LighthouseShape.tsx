// Pure presentational Lumen. Every animated value is a plain number prop.
// Used by Remotion (driven by useCurrentFrame) and for static poses in the app.
// No Remotion, no motion import, no rasters, no filters.
import * as React from 'react';
import { LIGHTHOUSE_PALETTE as P } from './palette';
import {
  VIEWBOX, VIEWBOX_COMPACT, LIGHT_CX, LIGHT_CY, RING_R, RING_LEN,
  Defs, Fog, Beam, Halo, Tower, EyesOpen, EyesClosed, Smile, Moon, Celebration, RingTrack,
} from './LighthouseParts';

export interface LighthouseShapeProps {
  /** Beam rotation in degrees around the lantern (idle sweep is about -6..6). */
  beamAngle?: number;
  /** 0..1 beam brightness. */
  beamOpacity?: number;
  /** 0..1 halo intensity (drives halo scale + opacity). */
  glow?: number;
  /** 0..1, 1 = open, 0.6 = narrowed (focus), 0 = closed. */
  eyeOpen?: number;
  /** Vertical float in viewBox px. */
  bob?: number;
  /** Fog horizontal drift in viewBox px. */
  fogOffset?: number;
  /** 0..1 fill of the optional ring. */
  progress?: number;
  /** 0..1 gold celebration (ring + sparkles). */
  celebrate?: number;
  /** Break mode: closed eyes + moon. */
  sleeping?: boolean;
  /** Rendered width/height in CSS px. */
  size?: number;
  showRing?: boolean;
  /** 32 px badge variant: tower, lantern, eyes, beam only. */
  compact?: boolean;
  title?: string;
  className?: string;
}

export const LighthouseShape: React.FC<LighthouseShapeProps> = ({
  beamAngle = 0,
  beamOpacity = 1,
  glow = 0.6,
  eyeOpen = 1,
  bob = 0,
  fogOffset = 0,
  progress = 0,
  celebrate = 0,
  sleeping = false,
  size = 120,
  showRing = false,
  compact = false,
  title = '',
  className,
}) => {
  const uid = React.useId().replace(/:/g, '');
  const towerId = `lt-tower-${uid}`;
  const beamId = `lt-beam-${uid}`;
  const haloScale = 0.85 + glow * 0.3;
  const eyeScale = Math.max(0.08, eyeOpen);

  return (
    <svg
      width={size}
      height={size}
      viewBox={compact ? VIEWBOX_COMPACT : VIEWBOX}
      role={title ? 'img' : 'presentation'}
      aria-label={title || undefined}
      aria-hidden={title ? undefined : true}
      className={className}
    >
      {title ? <title>{title}</title> : null}
      <Defs towerId={towerId} beamId={beamId} />
      {!compact && (
        <g transform={`translate(${fogOffset} 0)`}>
          <Fog />
        </g>
      )}
      <g transform={`translate(0 ${bob})`}>
        <g opacity={beamOpacity} transform={`rotate(${beamAngle} ${LIGHT_CX} ${LIGHT_CY})`}>
          <Beam beamId={beamId} />
        </g>
        {!compact && (
          <g
            opacity={0.4 + glow * 0.6}
            transform={`translate(${LIGHT_CX} ${LIGHT_CY}) scale(${haloScale}) translate(${-LIGHT_CX} ${-LIGHT_CY})`}
          >
            <Halo />
          </g>
        )}
        <Tower towerId={towerId} compact={compact} />
        {sleeping ? (
          <EyesClosed />
        ) : (
          <g transform={`translate(0 ${LIGHT_CY}) scale(1 ${eyeScale}) translate(0 ${-LIGHT_CY})`}>
            <EyesOpen />
          </g>
        )}
        {!compact && <Smile />}
      </g>
      {!compact && sleeping && <Moon />}
      {!compact && showRing && (
        <>
          <RingTrack />
          <circle
            cx="100" cy="100" r={RING_R} fill="none" stroke={P.neonBlue} strokeWidth="4" strokeLinecap="round"
            strokeDasharray={RING_LEN} strokeDashoffset={RING_LEN * (1 - Math.min(1, Math.max(0, progress)))}
            transform="rotate(-90 100 100)"
          />
        </>
      )}
      {!compact && celebrate > 0 && (
        <g
          opacity={Math.min(1, celebrate)}
          transform={`translate(100 100) scale(${0.7 + 0.3 * celebrate}) translate(-100 -100)`}
        >
          <Celebration />
        </g>
      )}
    </svg>
  );
};

export default LighthouseShape;
