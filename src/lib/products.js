import Papa from 'papaparse';
import { SHEET_CSV_URL, LOCALE, CURRENCY } from '../config.js';
import { demoRows } from '../data/demo.js';

// Column names exactly as they appear in the Google Sheet. They stay in Spanish
// because the shop owner is the one typing into that sheet — renaming them here
// would mean renaming the headers in her spreadsheet too.
const COLUMN = {
  id: 'id',
  name: 'nombre',
  category: 'categoria',
  brand: 'marca',
  price: 'precio',
  oldPrice: 'precio_antes',
  sizes: 'tallas',
  photoCount: 'num_fotos',
  sizeNote: 'nota_talla',
  description: 'descripcion',
  active: 'activo',
};

// Which size guide belongs to each category.
// Add new categories here when you invent them in the sheet. The keys are the
// values typed in the `categoria` column, so they stay in Spanish.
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

// Accepted spellings for "yes" in the `activo` column.
const AFFIRMATIVE = new Set(['si', 'sí', 'yes', 'true', 'x', '1', 'verdadero', 'activo']);

const clean = (v) => String(v ?? '').trim();

const slug = (v) =>
  clean(v)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

/** Turns "120.000", "$120000", "120,000" → 120000 */
function toNumber(v) {
  const digits = clean(v).replace(/[^\d]/g, '');
  return digits ? parseInt(digits, 10) : 0;
}

export function formatPrice(n) {
  return new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency: CURRENCY,
    maximumFractionDigits: 0,
  }).format(n);
}

/** Accepts keys with accents, capitals or spaces: "Nota talla" → "nota_talla" */
function normalizeKeys(row) {
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    out[slug(k).replace(/-/g, '_')] = v;
  }
  return out;
}

function normalizeRow(rawRow) {
  const row = normalizeKeys(rawRow);
  const category = clean(row[COLUMN.category]).toLowerCase();

  const sizes = clean(row[COLUMN.sizes])
    .split(/[,/|]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const price = toNumber(row[COLUMN.price]);
  const oldPrice = toNumber(row[COLUMN.oldPrice]);
  const onSale = oldPrice > price;

  return {
    id: slug(row[COLUMN.id]),
    name: clean(row[COLUMN.name]),
    category,
    brand: clean(row[COLUMN.brand]),
    price,
    priceText: formatPrice(price),
    oldPrice: onSale ? oldPrice : 0,
    oldPriceText: onSale ? formatPrice(oldPrice) : '',
    sizes,
    photoCount: Math.max(1, toNumber(row[COLUMN.photoCount]) || 1),
    sizeNote: clean(row[COLUMN.sizeNote]),
    description: clean(row[COLUMN.description]),
    sizeGuide: GUIDE_BY_CATEGORY[category] ?? 'top',
    active: AFFIRMATIVE.has(clean(row[COLUMN.active]).toLowerCase()),
  };
}

function isValid(product, seen) {
  if (!product.id || !product.name) return false; // empty rows at the end of the sheet
  if (!product.active) return false;
  if (seen.has(product.id)) {
    console.warn(`⚠ duplicate id in the sheet, ignoring the second row: ${product.id}`);
    return false;
  }
  seen.add(product.id);
  return true;
}

let cache = null;

/** Reads the sheet once per build and returns the active products. */
export async function getProducts() {
  if (cache) return cache;

  let rows = demoRows;

  if (SHEET_CSV_URL) {
    try {
      const res = await fetch(SHEET_CSV_URL);
      console.log(`ℹ Google Sheets: HTTP ${res.status} ${res.statusText}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const csv = await res.text();
      const parsed = Papa.parse(csv, { header: true, skipEmptyLines: true });
      if (!parsed.data.length) throw new Error('the sheet came back empty');
      rows = parsed.data;
      console.log(`✓ Google Sheets: ${rows.length} rows read`);
    } catch (err) {
      // Failing the build beats publishing an empty catalog by accident.
      throw new Error(
        `Could not read the Google Sheet (${err.message}).\n` +
          `Check that SHEET_CSV_URL in src/config.js is correct and that the sheet is published.`
      );
    }
  } else {
    console.log('ℹ SHEET_CSV_URL is empty: using demo products.');
  }

  const seen = new Set();
  cache = rows.map(normalizeRow).filter((product) => isValid(product, seen));

  if (!cache.length) throw new Error('No product has activo = SI.');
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
