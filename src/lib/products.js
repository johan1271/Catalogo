import { collection, getDocsFromServer, getFirestore } from 'firebase/firestore';
import { firebaseApp } from './firebase.js';
import { LOCALE, CURRENCY } from '../config.js';

export const COLLECTION = 'products';

/**
 * A product document, keyed by SKU (the document id — the SKU is the identifier
 * for everything internal, so there is no second id to keep in sync):
 *
 *   name          string    'Jean Levi's 501 azul medio'
 *   description   string
 *   price         number    135000  (no separators, no symbol)
 *   priceBefore   number    180000 or 0 — shows the discount badge when > price
 *   category      string    'jeans'  (lowercase, drives the size guide)
 *   brand         string    optional
 *   sizes         string[]  ['28', '30', '32']
 *   stock         number    0 means sold out
 *   images        object[]  [{ small, large }] — Storage download URLs, in order
 *   sizeGuideUrl  string    optional, overrides the built-in table
 *   active        boolean   false hides it from the catalog
 *   createdAt     number    Date.now() at creation, used for ordering
 *   updatedAt     number
 */

// Which built-in size guide belongs to each category. Categories are the values
// typed in the panel, so they stay in Spanish.
const GUIDE_BY_CATEGORY = {
  sandalias: 'footwear',
  tenis: 'footwear',
  zapatos: 'footwear',
  botas: 'footwear',
  jeans: 'bottom',
  pantalones: 'bottom',
  shorts: 'bottom',
  faldas: 'bottom',
  camisas: 'top',
  blusas: 'top',
  camisetas: 'top',
  chaquetas: 'top',
  vestidos: 'top',
};

const clean = (v) => String(v ?? '').trim();
const toNumber = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
};

export function formatPrice(n) {
  return new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency: CURRENCY,
    maximumFractionDigits: 0,
  }).format(n);
}

/** Firestore document → the shape the catalog components expect. */
function normalize(sku, data) {
  const category = clean(data.category).toLowerCase();
  const price = toNumber(data.price);
  const priceBefore = toNumber(data.priceBefore);
  const onSale = priceBefore > price;
  const stock = toNumber(data.stock);

  const images = Array.isArray(data.images)
    ? data.images
        .filter((img) => img && clean(img.large))
        .map((img) => ({ small: clean(img.small) || clean(img.large), large: clean(img.large) }))
    : [];

  return {
    sku,
    name: clean(data.name),
    description: clean(data.description),
    category,
    brand: clean(data.brand),
    price,
    priceText: formatPrice(price),
    priceBefore: onSale ? priceBefore : 0,
    priceBeforeText: onSale ? formatPrice(priceBefore) : '',
    sizes: Array.isArray(data.sizes) ? data.sizes.map(clean).filter(Boolean) : [],
    stock,
    soldOut: stock <= 0,
    images,
    sizeGuide: GUIDE_BY_CATEGORY[category] ?? 'top',
    sizeGuideUrl: clean(data.sizeGuideUrl),
    active: data.active === true,
    createdAt: Number(data.createdAt) || 0,
  };
}

function isValid(product) {
  if (!product.sku || !product.name) return false;
  if (!product.active) return false;
  if (!product.images.length) {
    console.warn(`⚠ ${product.sku} has no photos yet, leaving it out of the catalog.`);
    return false;
  }
  return true;
}

let cache = null;

/**
 * Reads the collection once per build. The catalog ships as static HTML, so
 * visitors trigger zero Firestore reads — a new product only appears after a
 * rebuild, which is what the Publicar button is for.
 */
export async function getProducts() {
  if (cache) return cache;

  const db = getFirestore(firebaseApp());

  let snapshot;
  try {
    // getDocsFromServer, not getDocs: on a connection or config failure the SDK
    // silently drops to offline mode and getDocs resolves with an EMPTY snapshot,
    // which is indistinguishable from "the collection has no documents". At build
    // time we never want cached data, and we do want a hard failure.
    snapshot = await getDocsFromServer(collection(db, COLLECTION));
  } catch (err) {
    // Failing the build beats publishing an empty catalog by accident.
    throw new Error(
      `Could not read Firestore (${err.message}).\n` +
        `Check FIREBASE_CONFIG in src/config.js, that Firestore exists, and that\n` +
        `firestore.rules allows public reads on the "${COLLECTION}" collection.`
    );
  }

  if (snapshot.metadata.fromCache) {
    throw new Error('Firestore answered from cache, so the data may be stale. Aborting the build.');
  }

  const all = snapshot.docs.map((doc) => normalize(doc.id, doc.data()));
  // Sorted here rather than with orderBy: it avoids requiring a composite index
  // and works even on documents written before createdAt existed.
  cache = all.filter(isValid).sort((a, b) => b.createdAt - a.createdAt);

  console.log(`✓ Firestore: ${all.length} documents, ${cache.length} published`);

  // An empty result is NOT a build failure. Firestore answered, so the wiring is
  // fine — there is simply nothing to publish yet, and the site has to build
  // anyway or you could never reach /admin to create the first product.
  // A genuine connection or rules problem throws above instead.
  if (!cache.length) {
    console.warn(
      all.length
        ? `⚠ ${all.length} document(s) found but none publishable: each needs active = true and at least one photo.`
        : '⚠ The products collection is empty. Create the first one at /admin.'
    );
  }
  return cache;
}

/** Unique values used to build the filters, already sorted. */
export function getFilterOptions(products) {
  const categories = [...new Set(products.map((p) => p.category))].sort();
  const brands = [...new Set(products.map((p) => p.brand).filter(Boolean))].sort();

  const sizes = [...new Set(products.flatMap((p) => p.sizes))].sort((a, b) => {
    const order = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
    const ia = order.indexOf(a.toUpperCase());
    const ib = order.indexOf(b.toUpperCase());
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    const na = parseFloat(a);
    const nb = parseFloat(b);
    if (!isNaN(na) && !isNaN(nb)) return na - nb;
    return a.localeCompare(b);
  });

  return { categories, brands, sizes };
}
