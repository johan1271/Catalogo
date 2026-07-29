import { LOCALE } from '../../config.js';
import { el, show, fromTemplate } from './dom.js';
import { onSession, signIn, signOutNow } from './session.js';
import { listProducts, skuExists, saveProduct, deleteProduct } from './products.js';
import { uploadPhoto, deleteOrphanPhotos, deleteAllPhotos } from './photos.js';
import { requestPublish } from './publish.js';

/**
 * Admin panel controller: the only layer here that touches the DOM. Firestore,
 * Storage and auth access live in the sibling modules.
 *
 * Rows and photo items are cloned from the <template> elements declared by
 * ProductTable.astro / PhotoPicker.astro rather than built with createElement,
 * so Astro's scoped styles keep applying to them.
 */

const SKU_RE = /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/;

/** Each key maps to an `f-<key>` input id in ProductForm.astro. */
const FIELDS = [
  'sku', 'category', 'name', 'description', 'price',
  'priceBefore', 'brand', 'stock', 'sizes', 'sizeGuideUrl',
];

let products = [];
let editingSku = null;   // null = creating
let shots = [];          // { kind:'existing'|'new', id, small, large, file, previewUrl }
let busy = false;

// ── Activity log ─────────────────────────────────────────────
function logTo(boxId, text, kind = '') {
  show(boxId, true);
  const line = document.createElement('div');
  if (kind) line.className = `msg--${kind}`;
  line.textContent = text;
  const box = el(boxId);
  box.append(line);
  box.scrollTop = box.scrollHeight;
  return line;
}

const formLog = (text, kind) => logTo('form-log', text, kind);
const listLog = (text, kind) => logTo('log', text, kind);

// ── Sesión ───────────────────────────────────────────────────
function wireSession() {
  el('login').addEventListener('submit', async (e) => {
    e.preventDefault();
    show('login-error', false);
    try {
      await signIn(el('email').value.trim(), el('password').value);
    } catch (err) {
      el('login-error').textContent = err.code === 'auth/invalid-credential'
        ? 'Correo o contraseña incorrectos.'
        : `No se pudo entrar: ${err.code ?? err.message}`;
      show('login-error', true);
    }
  });

  el('signout').addEventListener('click', () => signOutNow());

  onSession((user) => {
    show('login', !user);
    show('signout', !!user);
    show('list-view', !!user);
    show('form-view', false);
    el('who').textContent = user ? user.email : '';
    if (user) loadProducts();
  });
}

// ── Listado ──────────────────────────────────────────────────
async function loadProducts() {
  const status = el('list-status');
  status.className = 'msg';
  status.textContent = 'Cargando…';
  show('table', false);

  try {
    products = await listProducts();
    renderRows();
    status.textContent = products.length
      ? `${products.length} prenda${products.length === 1 ? '' : 's'}.`
      : 'Todavía no hay prendas. Crea la primera.';
    show('table', products.length > 0);
  } catch (err) {
    status.className = 'msg msg--bad';
    status.textContent = `No se pudo leer Firestore: ${err.code ?? err.message}`;
  }
}

function renderRows() {
  const rows = el('rows');
  rows.innerHTML = '';

  for (const product of products) {
    const row = fromTemplate('row-template');
    const cell = (name) => row.querySelector(`[data-cell="${name}"]`);

    if (!product.active) row.classList.add('is-hidden');

    cell('sku').textContent = product.sku;
    cell('name').textContent = product.name ?? '';
    cell('price').textContent = Number(product.price ?? 0).toLocaleString(LOCALE);
    cell('stock').textContent = String(product.stock ?? 0);
    cell('photos').textContent = String((product.images ?? []).length);

    const state = cell('state');
    if (!product.active) {
      state.classList.add('pill--off');
      state.textContent = 'Oculta';
    } else if (!Number(product.stock)) {
      state.classList.add('pill--out');
      state.textContent = 'Agotada';
    } else {
      state.classList.add('pill--on');
      state.textContent = 'Publicada';
    }

    row.querySelector('[data-act="edit"]')
      .addEventListener('click', () => openForm(product.sku));
    row.querySelector('[data-act="remove"]')
      .addEventListener('click', () => removeProduct(product.sku));

    rows.append(row);
  }
}

// ── Formulario ───────────────────────────────────────────────
function openForm(sku = null) {
  editingSku = sku;
  show('list-view', false);
  show('form-view', true);
  show('form-error', false);
  show('form-log', false);
  el('form-log').innerHTML = '';

  for (const field of FIELDS) el(`f-${field}`).value = '';
  el('f-stock').value = '1';
  el('f-active').checked = true;
  el('f-sku').disabled = false;
  shots = [];

  if (sku) {
    const product = products.find((p) => p.sku === sku);
    el('form-title').textContent = `Editar ${sku}`;
    el('f-sku').value = sku;
    el('f-sku').disabled = true; // the SKU is the document id
    el('f-category').value = product.category ?? '';
    el('f-name').value = product.name ?? '';
    el('f-description').value = product.description ?? '';
    el('f-price').value = product.price ?? '';
    el('f-priceBefore').value = product.priceBefore || '';
    el('f-brand').value = product.brand ?? '';
    el('f-stock').value = product.stock ?? 0;
    el('f-sizes').value = (product.sizes ?? []).join(', ');
    el('f-sizeGuideUrl').value = product.sizeGuideUrl ?? '';
    el('f-active').checked = product.active === true;
    shots = (product.images ?? []).map((img) => ({
      kind: 'existing',
      id: img.id,
      small: img.small,
      large: img.large,
    }));
  } else {
    el('form-title').textContent = 'Nueva prenda';
  }

  renderShots();
}

function closeForm() {
  releasePreviews();
  shots = [];
  show('form-view', false);
  show('list-view', true);
}

function failForm(message) {
  el('form-error').textContent = message;
  show('form-error', true);
  return null;
}

function readForm() {
  const sku = el('f-sku').value.trim().toUpperCase();
  const name = el('f-name').value.trim();
  const category = el('f-category').value.trim().toLowerCase();
  const price = Number(el('f-price').value);

  if (!SKU_RE.test(sku)) return failForm('El SKU solo admite mayúsculas, números y guiones. Ej: CAM-001');
  if (!name) return failForm('Falta el nombre.');
  if (!category) return failForm('Falta la categoría.');
  if (!Number.isFinite(price) || price <= 0) return failForm('El precio debe ser un número mayor que 0.');
  if (!shots.length) return failForm('Agrega al menos una foto: el catálogo no publica prendas sin fotos.');

  return {
    sku,
    data: {
      name,
      category,
      description: el('f-description').value.trim(),
      price: Math.round(price),
      priceBefore: Math.max(0, Math.round(Number(el('f-priceBefore').value) || 0)),
      brand: el('f-brand').value.trim(),
      stock: Math.max(0, Math.round(Number(el('f-stock').value) || 0)),
      sizes: el('f-sizes').value.split(',').map((s) => s.trim()).filter(Boolean),
      sizeGuideUrl: el('f-sizeGuideUrl').value.trim(),
      active: el('f-active').checked,
    },
  };
}

// ── Fotos ────────────────────────────────────────────────────
function releasePreviews() {
  for (const shot of shots) if (shot.previewUrl) URL.revokeObjectURL(shot.previewUrl);
}

function addFiles(fileList) {
  for (const file of fileList) {
    if (!file.type.startsWith('image/')) continue;
    shots.push({ kind: 'new', file, previewUrl: URL.createObjectURL(file) });
  }
  renderShots();
}

function moveShot(from, to) {
  if (to < 0 || to >= shots.length) return;
  [shots[from], shots[to]] = [shots[to], shots[from]];
  renderShots();
}

function renderShots() {
  const list = el('shots');
  list.innerHTML = '';

  shots.forEach((shot, i) => {
    const item = fromTemplate('shot-template');
    const part = (name) => item.querySelector(`[data-cell="${name}"]`);

    part('n').textContent = String(i + 1);
    part('name').textContent = shot.kind === 'new' ? shot.file.name : 'ya subida';
    part('cover').hidden = i !== 0;
    item.querySelector('img').src = shot.kind === 'new' ? shot.previewUrl : shot.small;

    const up = item.querySelector('[data-act="up"]');
    const down = item.querySelector('[data-act="down"]');
    up.disabled = i === 0;
    down.disabled = i === shots.length - 1;
    up.addEventListener('click', () => moveShot(i, i - 1));
    down.addEventListener('click', () => moveShot(i, i + 1));

    item.querySelector('[data-act="remove"]').addEventListener('click', () => {
      if (shots[i].previewUrl) URL.revokeObjectURL(shots[i].previewUrl);
      shots.splice(i, 1);
      renderShots();
    });

    list.append(item);
  });
}

function wirePhotoPicker() {
  const drop = el('drop');

  drop.addEventListener('click', () => el('files').click());
  el('files').addEventListener('change', (e) => addFiles(e.target.files));

  for (const type of ['dragenter', 'dragover']) {
    drop.addEventListener(type, (e) => {
      e.preventDefault();
      drop.classList.add('is-over');
    });
  }
  for (const type of ['dragleave', 'drop']) {
    drop.addEventListener(type, () => drop.classList.remove('is-over'));
  }
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    addFiles(e.dataTransfer.files);
  });
}

// ── Guardar ──────────────────────────────────────────────────
async function save() {
  if (busy) return;
  show('form-error', false);

  const parsed = readForm();
  if (!parsed) return;
  const { sku, data } = parsed;

  busy = true;
  el('save').disabled = true;
  el('form-log').innerHTML = '';

  try {
    if (!editingSku && (await skuExists(sku))) {
      throw new Error(`Ya existe una prenda con el SKU ${sku}.`);
    }

    // Upload the new photos; keep the ones already in Storage.
    const images = [];
    for (let i = 0; i < shots.length; i++) {
      const shot = shots[i];
      if (shot.kind === 'existing') {
        images.push({ id: shot.id, small: shot.small, large: shot.large });
        continue;
      }

      const line = formLog(`Foto ${i + 1}: redimensionando…`);
      images.push(await uploadPhoto(sku, shot.file, (suffix, bytes) => {
        line.textContent =
          `Foto ${i + 1}: subiendo ${suffix} (${Math.round(bytes / 1024)} KB)…`;
      }));
      line.textContent = `✓ Foto ${i + 1} lista`;
      line.className = 'msg--good';
    }

    const previous = editingSku ? products.find((p) => p.sku === sku) : null;
    await saveProduct(sku, data, images, previous?.createdAt);

    try {
      await deleteOrphanPhotos(sku, images);
    } catch (err) {
      // Not fatal: the product saved fine, there is just a leftover file.
      formLog(`⚠ Quedaron fotos viejas sin borrar (${err.code ?? err.message})`, 'bad');
    }

    formLog('✓ Guardada. Recuerda Publicar para que se vea en la web.', 'good');
    releasePreviews();
    shots = [];
    await loadProducts();
    show('form-view', false);
    show('list-view', true);
  } catch (err) {
    failForm(`No se pudo guardar: ${err.code ?? err.message}`);
  } finally {
    busy = false;
    el('save').disabled = false;
  }
}

// ── Borrar ───────────────────────────────────────────────────
async function removeProduct(sku) {
  if (!confirm(`¿Borrar ${sku}? Se eliminan también sus fotos. Esto no se puede deshacer.`)) return;

  try {
    await deleteProduct(sku);
    await deleteAllPhotos(sku);
    await loadProducts();
  } catch (err) {
    el('list-status').className = 'msg msg--bad';
    el('list-status').textContent = `No se pudo borrar: ${err.code ?? err.message}`;
  }
}

// ── Publicar ─────────────────────────────────────────────────
async function publish() {
  const button = el('publish');
  button.disabled = true;
  try {
    await requestPublish();
    listLog('✓ Publicando. En 1 o 2 minutos está en la web.', 'good');
  } catch (err) {
    listLog(`✗ No se pudo publicar: ${err.message}`, 'bad');
  }
  button.disabled = false;
}

// ── Arranque ─────────────────────────────────────────────────
export function start() {
  wireSession();
  wirePhotoPicker();
  el('new').addEventListener('click', () => openForm(null));
  el('cancel').addEventListener('click', closeForm);
  el('save').addEventListener('click', save);
  el('publish').addEventListener('click', publish);
}
