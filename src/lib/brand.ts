export const BRAND_NAME = 'Focus Advantage';
export const COMPANY_NAME = 'Melcom Technologies Ltd.';
export const COMPANY_ADDRESS = 'Unit 317, 2116 27 Avenue NE, Calgary AB T2E 7A6';
export const SUPPORT_EMAIL = 'hello@focusadvantage.io';
export const SITE_URL = 'https://focusadvantage.io';
/** Placeholder on purpose. Replace with the deploy date when these pages go live. */
export const LEGAL_EFFECTIVE_DATE = '[EFFECTIVE DATE: set at deploy]';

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
