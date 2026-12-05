export const BRAND_NAME = 'Focus Advantage';
export const COMPANY_NAME = 'Melcom Technologies Ltd.';
export const COMPANY_ADDRESS = 'Unit 317, 2116 27 Avenue NE, Calgary AB T2E 7A6';
export const SUPPORT_EMAIL = 'hello@focusadvantage.io';
export const SITE_URL = 'https://focusadvantage.io';
/**
 * Last-updated date shown on /privacy and /terms.
 * Stamped at Vite build time (the calendar date of the build in America/Edmonton).
 * Preview and local builds fall back to today's date in America/Edmonton.
 * A Vercel production build (VERCEL_ENV=production) fails if
 * VITE_LEGAL_LAST_UPDATED is unset, so the date must be pinned at deploy
 * to a "D Month YYYY" string (example: "5 December 2026"). The literal
 * placeholder "[LAST UPDATED: set at deploy]" is never rendered.
 */
export const LEGAL_LAST_UPDATED = import.meta.env.VITE_LEGAL_LAST_UPDATED;

export const SUPPORT_MAILTO = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Focus Advantage support')}`;
export const DELETE_ACCOUNT_MAILTO = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Delete my Focus Advantage account')}`;

export const LEGAL_ROUTES = {
  privacy: '/privacy',
  terms: '/terms',
  support: '/support',
  deleteAccount: '/delete-account',
} as const;

export const LEGAL_LINKS = [
  { to: LEGAL_ROUTES.privacy, label: 'Privacy' },
  { to: LEGAL_ROUTES.terms, label: 'Terms' },
  { to: LEGAL_ROUTES.support, label: 'Support' },
  { to: LEGAL_ROUTES.deleteAccount, label: 'Delete account' },
] as const;
