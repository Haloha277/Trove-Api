import { createHmac, timingSafeEqual } from 'node:crypto';
export function signImageToken(payload, secret) {
  if (!secret) throw new Error('IMAGE_PROXY_SECRET is required');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`;
}
export function verifyImageToken(token, secret) {
  if (!secret || typeof token !== 'string') return null;
  const [body, signature, extra] = token.split('.');
  if (!body || !signature || extra) return null;
  const expected = createHmac('sha256', secret).update(body).digest();
  let actual;
  try { actual = Buffer.from(signature, 'base64url'); } catch { return null; }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return payload && typeof payload === 'object' && payload.exp > Math.floor(Date.now() / 1000) ? payload : null;
  } catch { return null; }
}
