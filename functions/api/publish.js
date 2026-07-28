import { json, requirePost, requireToken } from './_shared.js';

// Triggers the Cloudflare Pages / Netlify deploy hook so the catalog rebuilds
// with the new photos. The hook URL stays server-side: anyone holding it can
// spend your build minutes.
export async function onRequest({ request, env }) {
  const wrongMethod = requirePost(request);
  if (wrongMethod) return wrongMethod;

  const denied = requireToken(request, env);
  if (denied) return denied;

  if (!env.DEPLOY_HOOK_URL) {
    return json({ error: 'Falta DEPLOY_HOOK_URL en el servidor.' }, 500);
  }

  let res;
  try {
    res = await fetch(env.DEPLOY_HOOK_URL, { method: 'POST' });
  } catch (err) {
    return json({ error: `No se pudo llamar al deploy hook: ${err.message}` }, 502);
  }

  if (!res.ok) {
    return json({ error: `El deploy hook respondió ${res.status}.` }, 502);
  }

  return json({ ok: true });
}
