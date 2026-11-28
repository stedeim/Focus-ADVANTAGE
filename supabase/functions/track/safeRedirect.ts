// Pure helper (no Deno APIs) so Node tests can import it.
// The click-tracking redirect must never send a reader to an arbitrary host.

export const DEFAULT_REDIRECT_ORIGIN = 'https://focusadvantage.io';
export const KNOWN_REDIRECT_HOSTS = ['focusadvantage.io', 'www.focusadvantage.io'] as const;

type Options = {
  /** The configured APP_URL. Its host is allowed in addition to the known hosts. */
  appUrl?: string | null;
};

function parseHttpsOrigin(value: string | null | undefined): URL | null {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Returns a URL that is safe to redirect to. Allowed: https URLs on the APP_URL
 * host or a known Focus Advantage host, and same-site paths such as "/account".
 * Anything else (other hosts, http, javascript:, protocol-relative, userinfo,
 * backslash tricks) falls back to the app home.
 */
export function resolveSafeRedirect(raw: string | null | undefined, options: Options = {}): string {
  const app = parseHttpsOrigin(options.appUrl);
  const fallbackOrigin = app ? app.origin : DEFAULT_REDIRECT_ORIGIN;
  const fallback = `${fallbackOrigin}/`;
  if (!raw) return fallback;

  const value = raw.trim();
  if (!value || /[\u0000-\u001f\u007f]/.test(value) || value.includes('\\')) return fallback;

  // Same-site path. A leading "//" is a protocol-relative URL, not a path.
  if (value.startsWith('/')) {
    return value.startsWith('//') ? fallback : `${fallbackOrigin}${value}`;
  }

  const target = parseHttpsOrigin(value);
  if (!target) return fallback;
  if (target.username || target.password) return fallback;

  const allowedHosts = new Set<string>(KNOWN_REDIRECT_HOSTS);
  if (app) allowedHosts.add(app.hostname);
  if (!allowedHosts.has(target.hostname)) return fallback;
  if (target.port && target.port !== '443') return fallback;

  return target.toString();
}
