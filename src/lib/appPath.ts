import { LEGAL_ROUTES } from './brand';

const LEGAL_PATHS = new Set<string>(Object.values(LEGAL_ROUTES));

export const normalizePath = (pathname: string) => {
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
};

export const isLegalPath = (pathname: string) => LEGAL_PATHS.has(normalizePath(pathname));

export const navigateTo = (path: string) => {
  const next = normalizePath(path);
  window.history.pushState({}, '', next);
  window.dispatchEvent(new PopStateEvent('popstate'));
};
