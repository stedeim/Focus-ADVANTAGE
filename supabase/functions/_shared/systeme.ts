import { env } from './server.ts';
export async function systeme(path: string, method = 'GET', body?: unknown, allowMissing = false) {
  const response = await fetch(`https://api.systeme.io/api/${path}`, { method,
    headers: { 'X-API-Key': env('SYSTEME_API_KEY'), 'Content-Type': method === 'PATCH' ? 'application/merge-patch+json' : 'application/json', accept: 'application/json' },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15_000) });
  if (allowMissing && response.status === 404) return null;
  if (!response.ok) throw new Error(`Sequence provider request failed (${response.status}).`);
  return response.status === 204 ? null : await response.json();
}
