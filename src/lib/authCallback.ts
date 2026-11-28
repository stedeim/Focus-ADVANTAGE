/** Accept credentials only from the registered auth callback, never billing or arbitrary links. */
export function isNativeAuthCallback(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'focusadvantage:' && url.hostname === 'auth' && url.pathname === '/callback' && !url.username && !url.password && !url.port;
  } catch { return false; }
}
