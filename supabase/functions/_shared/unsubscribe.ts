const bytes = (value: string) => new TextEncoder().encode(value);
const key = (secret: string) => crypto.subtle.importKey('raw', bytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
export async function unsubscribeToken(userId: string, secret: string) {
  if (secret.length < 32) throw new Error('Unsubscribe signing secret must be at least 32 characters.');
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', await key(secret), bytes(`unsubscribe:${userId}`)));
  return btoa(String.fromCharCode(...signature)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export async function verifyUnsubscribe(userId: string, token: string, secret: string) {
  try {
    if (!/^[0-9a-f-]{36}$/i.test(userId) || !/^[A-Za-z0-9_-]{43}$/.test(token) || secret.length < 32) return false;
    const signature = Uint8Array.from(atob(token.replace(/-/g, '+').replace(/_/g, '/') + '='), (c) => c.charCodeAt(0));
    return await crypto.subtle.verify('HMAC', await key(secret), signature, bytes(`unsubscribe:${userId}`));
  } catch { return false; }
}
