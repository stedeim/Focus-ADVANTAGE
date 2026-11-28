export type Identity = { id: string; email: string };

const BODY_LIMIT = 8_192;

async function readBody(request: Request): Promise<{ raw: string } | null> {
  if (Number(request.headers.get('content-length')) > BODY_LIMIT) return null;
  const reader = request.body?.getReader();
  if (!reader) return { raw: '' };
  const decoder = new TextDecoder();
  let raw = '';
  let received = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return { raw: raw + decoder.decode() };
      received += value.byteLength;
      if (received > BODY_LIMIT) {
        void reader.cancel().catch(() => undefined);
        return null;
      }
      raw += decoder.decode(value, { stream: true });
    }
  } finally { reader.releaseLock(); }
}

export function createPremiumHandler(deps: {
  authenticate: (request: Request) => Promise<Identity | null>;
  hasPremium: (identity: Identity) => Promise<boolean>;
  run: (identity: Identity, body: Record<string, unknown>) => Promise<Response>;
  json: (value: unknown, status?: number) => Response;
  cors: Record<string, string>;
}) {
  return async (request: Request) => {
    if (request.method === 'OPTIONS') return new Response('ok', { headers: deps.cors });
    if (request.method !== 'POST') return deps.json({ error: 'Method not allowed.' }, 405);
    try {
      const identity = await deps.authenticate(request);
      if (!identity) return deps.json({ error: 'Sign in with your verified Focus Advantage account.' }, 401);
      if (!await deps.hasPremium(identity)) return deps.json({ error: 'An active Premium subscription is required.' }, 403);
      const input = await readBody(request);
      if (!input) return deps.json({ error: 'This request is too long.' }, 413);
      let body;
      try { body = JSON.parse(input.raw); } catch {
        return deps.json({ error: 'Invalid request.' }, 400);
      }
      if (typeof body?.action !== 'string' || !body.action) return deps.json({ error: 'Choose a Premium tool action.' }, 400);
      return await deps.run(identity, body);
    } catch {
      return deps.json({ error: 'This Premium tool is temporarily unavailable. Try again shortly.' }, 503);
    }
  };
}
