// Helpers shared by the API Functions. Files starting with "_" are not routed
// by Cloudflare Pages, so this stays importable-only.

export function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

/**
 * Both endpoints export a single `onRequest` and check the method here, rather
 * than relying on `onRequestPost` alone: with only a method-specific handler,
 * Pages lets other methods fall through to the static assets and a GET on
 * /api/sign answers 200 with the catalog homepage.
 */
export function requirePost(request) {
  if (request.method === 'POST') return null;
  return new Response(JSON.stringify({ error: 'Método no permitido.' }), {
    status: 405,
    headers: { 'content-type': 'application/json; charset=utf-8', allow: 'POST' },
  });
}

/** Length-safe comparison so the token check does not leak its length by timing. */
function sameSecret(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Second lock, behind Cloudflare Access. Access is the real gate; this keeps the
 * endpoint from being wide open before Access is configured, and if it is ever
 * misconfigured later.
 *
 * Returns null when the caller is allowed, or a Response to return as-is.
 */
export function requireToken(request, env) {
  if (!env.UPLOAD_TOKEN) {
    return json({ error: 'UPLOAD_TOKEN is not configured on the server.' }, 500);
  }
  const sent = request.headers.get('x-upload-token') ?? '';
  if (!sameSecret(sent, env.UPLOAD_TOKEN)) {
    return json({ error: 'Clave incorrecta.' }, 401);
  }
  return null;
}
