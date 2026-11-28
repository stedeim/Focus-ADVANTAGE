// Shared static geometry for Lumen. Pure SVG, no runtime deps beyond React.
// No <image>, no rasters, no filters, no blurs. "Glow" = translucent shapes.
// viewBox is 0 0 200 200. Pivot of the light (lantern centre) is (100, 74).
import * as React from 'react';
import { LIGHTHOUSE_PALETTE as P } from './palette';

export const VIEWBOX = '0 0 200 200';
/** Tighter square crop for the 32 px badge so the tower fills the frame. */
export const VIEWBOX_COMPACT = '26 38 148 148';
export const LIGHT_CX = 100;
export const LIGHT_CY = 74;
export const RING_R = 94;
export const RING_LEN = 2 * Math.PI * RING_R; // 590.6

export const Defs: React.FC<{ towerId: string; beamId: string }> = ({ towerId, beamId }) => (
  <defs>
    <linearGradient id={towerId} x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stopColor={P.navyLight} />
      <stop offset="1" stopColor={P.coverDeepBlue} />
    </linearGradient>
    <linearGradient id={beamId} x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stopColor={P.neonBlue} stopOpacity="0.85" />
      <stop offset="1" stopColor={P.neonBlue} stopOpacity="0" />
    </linearGradient>
  </defs>
);

/** Two soft fog banks at the base (drift with translateX). */
export const Fog: React.FC = () => (
  <>
    <ellipse cx="58" cy="176" rx="72" ry="13" fill={P.fogB} opacity="0.45" />
    <ellipse cx="150" cy="183" rx="64" ry="11" fill={P.fogA} opacity="0.7" />
  </>
);

/** Beam cones, drawn to the right (with gradient) and a faint one to the left. Rotate around (100,74). */
export const Beam: React.FC<{ beamId: string }> = ({ beamId }) => (
  <>
    <polygon points="112,68 200,36 200,112 112,80" fill={P.neonBlue} opacity="0.12" />
    <polygon points="112,70 200,54 200,94 112,78" fill={`url(#${beamId})`} />
    <polygon points="88,70 0,58 0,90 88,78" fill={P.neonBlue} opacity="0.14" />
  </>
);

/** Halo behind the lantern (scale + opacity = glow pulse). */
export const Halo: React.FC = () => (
  <>
    <circle cx={LIGHT_CX} cy={LIGHT_CY} r="30" fill={P.neonBlue} opacity="0.10" />
    <circle cx={LIGHT_CX} cy={LIGHT_CY} r="20" fill={P.neonBlue} opacity="0.16" />
  </>
);

/** Tower, bands, door, gallery deck, lantern room and roof. */
export const Tower: React.FC<{ towerId: string; compact?: boolean }> = ({ towerId, compact }) => (
  <>
    <path d="M78 184 L86 96 H114 L122 184 Z" fill={`url(#${towerId})`} />
    {!compact && (
      <>
        <path d="M83.7 120 L84.6 110 H115.4 L116.3 120 Z" fill={P.electricBlue} opacity="0.7" />
        <path d="M81.4 150 L82.3 140 H117.7 L118.6 150 Z" fill={P.electricBlue} opacity="0.7" />
        <rect x="94" y="166" width="12" height="18" rx="6" fill={P.bg} />
      </>
    )}
    <rect x="80" y="90" width="40" height="7" rx="3" fill={P.electricBlue} />
    <rect x="86" y="60" width="28" height="30" rx="6" fill={P.navy} stroke={P.neonBlue} strokeWidth="2" />
    <path d="M83 61 Q100 36 117 61 Z" fill={P.electricBlue} />
    {!compact && <circle cx="100" cy="42" r="3" fill={P.neonBlue} />}
  </>
);

/** Open eyes (scaleY around y=74 for blink / narrowing). */
export const EyesOpen: React.FC = () => (
  <>
    <ellipse cx="94" cy="74" rx="2.8" ry="3.8" fill={P.ice} />
    <ellipse cx="106" cy="74" rx="2.8" ry="3.8" fill={P.ice} />
  </>
);

/** Closed, content eyes for break mode (one path, two arcs). */
export const EyesClosed: React.FC = () => (
  <path d="M90.5 74 Q94 77 97.5 74 M102.5 74 Q106 77 109.5 74" stroke={P.ice} strokeWidth="1.8" strokeLinecap="round" fill="none" />
);

export const Smile: React.FC = () => (
  <path d="M96.5 81 Q100 84 103.5 81" stroke={P.ice} strokeWidth="1.6" strokeLinecap="round" fill="none" />
);

/** Crescent moon for break mode. */
export const Moon: React.FC = () => (
  <path d="M160 26 A13 13 0 0 0 160 52 A16 16 0 0 1 160 26 Z" fill={P.ice} opacity="0.8" />
);

/** Gold celebration: ring + four 4-point sparkles (one path). Scale around (100,100). */
export const Celebration: React.FC = () => (
  <>
    <circle cx="100" cy="100" r="78" fill="none" stroke={P.gold} strokeWidth="3" />
    <path
      d="M40 44 L43 52 L51 55 L43 58 L40 66 L37 58 L29 55 L37 52 Z M160 40 L162.5 47 L169.5 49.5 L162.5 52 L160 59 L157.5 52 L150.5 49.5 L157.5 47 Z M32 118 L34 124 L40 126 L34 128 L32 134 L30 128 L24 126 L30 124 Z M168 112 L170.5 119 L177.5 121.5 L170.5 124 L168 131 L165.5 124 L158.5 121.5 L165.5 119 Z"
      fill={P.goldLight}
    />
  </>
);

/** Optional progress ring track (use only when the host screen has no ring of its own). */
export const RingTrack: React.FC = () => (
  <circle cx="100" cy="100" r={RING_R} fill="none" stroke={P.navyLight} strokeWidth="4" />
);
