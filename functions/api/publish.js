import { json, requirePost } from './_shared.js';

/**
 * Triggers the deploy hook so the catalog rebuilds with the latest Firestore data.
 *
 * The hook URL stays server-side: anyone holding it can burn your build quota
 * (Cloudflare Pages allows 500 builds/month on the free plan).
 *
 * Authorisation reuses Firebase Auth rather than adding a second system: the panel
 * sends the signed-in user's ID token, and we validate it with Identity Toolkit.
 * That endpoint both proves the token is genuine and unexpired and returns the
 * account, so we can check the email against the allowed list — the same check the
 * Firestore rules make.
 */
async function verifyIdToken(idToken, apiKey) {
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!res.ok) return null;
  const body = await res.json();
  const user = body?.users?.[0];
  return user?.email ? user.email.toLowerCase() : null;
}

export async function onRequest({ request, env }) {
  const wrongMethod = requirePost(request);
  if (wrongMethod) return wrongMethod;

  const missing = ['DEPLOY_HOOK_URL', 'FIREBASE_API_KEY', 'ADMIN_EMAILS'].filter((n) => !env[n]);
  if (missing.length) {
    return json({ error: `Faltan variables en el servidor: ${missing.join(', ')}` }, 500);
  }

  let idToken;
  try {
    ({ idToken } = await request.json());
  } catch {
    return json({ error: 'Cuerpo inválido: se esperaba JSON.' }, 400);
  }
  if (!idToken || typeof idToken !== 'string') {
    return json({ error: 'Falta el idToken.' }, 400);
  }

  const email = await verifyIdToken(idToken, env.FIREBASE_API_KEY);
  if (!email) {
    return json({ error: 'Sesión no válida. Vuelve a entrar.' }, 401);
  }

  const allowed = env.ADMIN_EMAILS.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (!allowed.includes(email)) {
    return json({ error: `${email} no tiene permiso para publicar.` }, 403);
  }

  let res;
  try {
    res = await fetch(env.DEPLOY_HOOK_URL, { method: 'POST' });
  } catch (err) {
    // The Workers runtime reports DNS and connection failures as an opaque
    // "internal error; reference = ...", which reads like a bug in this endpoint.
    // It almost always means DEPLOY_HOOK_URL is unset, a placeholder, or unreachable.
    return json(
      {
        error:
          `No se pudo contactar el deploy hook (${err.message}). ` +
          `Revisa que DEPLOY_HOOK_URL sea una URL real y alcanzable: ` +
          `Pages → Settings → Builds & deployments → Deploy hooks.`,
      },
      502
    );
  }
  if (!res.ok) {
    return json({ error: `El deploy hook respondió ${res.status}.` }, 502);
  }

  return json({ ok: true });
}
