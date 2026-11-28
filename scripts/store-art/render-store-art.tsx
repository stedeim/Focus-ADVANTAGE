// Draft store art from Lumen (static pose). Writes SVGs to the folder given as argv[2].
// Copy on the art is the approved end card only ("Lumen" / "The Focus Advantage").
// Rasterise with headless Chrome (see docs in the plan). PNG outputs are not committed.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { mkdirSync, writeFileSync } from 'node:fs';
import { LighthouseShape } from '../../src/components/mascot/lighthouse/LighthouseShape';
import { LIGHTHOUSE_PALETTE as P } from '../../src/components/mascot/lighthouse/palette';

const out = process.argv[2] || 'store-art-out';
mkdirSync(out, { recursive: true });

// Inner SVG of Lumen with the viewBox cropped so the tower fills the frame.
const lumen = (size: number, extra: Record<string, unknown> = {}) =>
  renderToStaticMarkup(createElement(LighthouseShape, { size, glow: 0.8, title: 'Lumen, the Focus Advantage lighthouse', ...extra }));

// Soft radial fade so the beam and fog banks dissolve instead of ending on the shape's hard crop edge.
const faded = (inner: string, id: string, x: number, y: number, size: number) =>
  `<defs><radialGradient id="${id}f" cx="50%" cy="50%" r="50%"><stop offset="0.82" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient>` +
  `<mask id="${id}m" maskUnits="userSpaceOnUse" x="${x}" y="${y}" width="${size}" height="${size}"><rect x="${x}" y="${y}" width="${size}" height="${size}" fill="url(#${id}f)"/></mask></defs>` +
  `<g mask="url(#${id}m)">${inner}</g>`;

const bg = (w: number, h: number, id: string) =>
  `<defs><radialGradient id="${id}" cx="50%" cy="42%" r="75%"><stop offset="0" stop-color="${P.navyLight}"/><stop offset="1" stop-color="${P.bg}"/></radialGradient></defs>` +
  `<rect width="${w}" height="${h}" fill="url(#${id})"/>`;

// Icon: full-bleed square, no transparency, tower centred, no text.
const icon = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${bg(1024, 1024, 'g1')}${faded(`<g transform="translate(12 -30)">${lumen(1000)}</g>`, 'i', 12, -30, 1000)}</svg>`;
// Splash: Lumen centred on the dark field, generous margin.
const splash = `<svg xmlns="http://www.w3.org/2000/svg" width="2732" height="2732" viewBox="0 0 2732 2732">${bg(2732, 2732, 'g2')}${faded(`<g transform="translate(866 766)">${lumen(1000)}</g>`, 's', 866, 766, 1000)}</svg>`;
// Play feature graphic 1024x500.
const feature = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="500" viewBox="0 0 1024 500">${bg(1024, 500, 'g3')}` +
  `${faded(`<g transform="translate(540 20)">${lumen(460)}</g>`, 'f', 540, 20, 460)}` +
  `<text x="72" y="236" font-family="Inter, Helvetica, Arial, sans-serif" font-size="84" font-weight="700" fill="#FFFFFF">Lumen</text>` +
  `<text x="72" y="300" font-family="Inter, Helvetica, Arial, sans-serif" font-size="36" font-weight="500" fill="${P.ice}">The Focus Advantage</text></svg>`;

writeFileSync(`${out}/icon-1024.svg`, icon);
writeFileSync(`${out}/splash-2732.svg`, splash);
writeFileSync(`${out}/feature-graphic-1024x500.svg`, feature);
console.log('wrote', out);
