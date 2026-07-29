import { idToken } from './session.js';

/**
 * Asks /api/publish to hit the Cloudflare deploy hook, which rebuilds the site
 * so the new products show up. The deploy hook URL stays server-side.
 */
export async function requestPublish() {
  const res = await fetch('/api/publish', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ idToken: await idToken() }),
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}
