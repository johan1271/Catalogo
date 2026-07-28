import { json, requirePost, requireToken } from './_shared.js';

// The uploader never sends a public_id. It sends a product id and a photo number,
// and this Function builds the public_id itself — so a caller cannot aim an upload
// at an arbitrary asset and overwrite it.
const PRODUCT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_PRODUCT_ID_LENGTH = 80;
const MAX_PHOTOS = 12;

async function sha1Hex(text) {
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Cloudinary signs the upload params, not the file: sort them by key, join as a
 * query string, append the API secret, then SHA-1 the result. Whatever is signed
 * here has to be sent verbatim by the browser, so we hand the client the exact set.
 */
async function signParams(params, apiSecret) {
  const canonical = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  return sha1Hex(canonical + apiSecret);
}

export async function onRequest({ request, env }) {
  const wrongMethod = requirePost(request);
  if (wrongMethod) return wrongMethod;

  const denied = requireToken(request, env);
  if (denied) return denied;

  const missing = ['CLOUDINARY_CLOUD', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'].filter(
    (name) => !env[name]
  );
  if (missing.length) {
    return json({ error: `Faltan variables en el servidor: ${missing.join(', ')}` }, 500);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Cuerpo inválido: se esperaba JSON.' }, 400);
  }

  const id = String(body?.id ?? '').trim();
  const index = Number(body?.index);

  if (!id || id.length > MAX_PRODUCT_ID_LENGTH || !PRODUCT_ID.test(id)) {
    return json({ error: `id de producto inválido: "${id}"` }, 400);
  }
  if (!Number.isInteger(index) || index < 1 || index > MAX_PHOTOS) {
    return json({ error: `Número de foto fuera de rango (1–${MAX_PHOTOS}): ${body?.index}` }, 400);
  }

  const folder = env.CLOUDINARY_FOLDER || 'productos';
  const publicId = `${folder}/${id}/${index}`;

  // overwrite so re-uploading photo 1 replaces it, invalidate so the CDN stops
  // serving the old one. Without invalidate she would replace a photo and still
  // see the previous version for hours.
  const params = {
    invalidate: 'true',
    overwrite: 'true',
    public_id: publicId,
    timestamp: String(Math.floor(Date.now() / 1000)),
  };

  return json({
    uploadUrl: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD}/image/upload`,
    apiKey: env.CLOUDINARY_API_KEY,
    params,
    signature: await signParams(params, env.CLOUDINARY_API_SECRET),
    publicId,
    // What the catalog will ask for once this upload lands.
    deliveryUrl: `https://res.cloudinary.com/${env.CLOUDINARY_CLOUD}/image/upload/${publicId}.jpg`,
  });
}
