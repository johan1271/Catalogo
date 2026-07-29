import {
  getStorage, ref, uploadBytes, getDownloadURL, listAll, deleteObject,
} from 'firebase/storage';
import { firebaseApp } from '../firebase.js';

/**
 * Photo pipeline for the admin panel. DOM-free apart from the canvas used to
 * re-encode images.
 */

const storage = getStorage(firebaseApp());

/** Two variants per photo: one for cards, one for the product page. */
const VARIANTS = [
  { suffix: 'large', maxWidth: 1400, quality: 0.82 },
  { suffix: 'small', maxWidth: 600, quality: 0.8 },
];

/**
 * Storage serves files as uploaded — it does not transform anything. So the
 * browser does the work: downscale and re-encode to JPEG before uploading.
 * imageOrientation 'from-image' matters: phone photos carry EXIF rotation and
 * would otherwise be saved sideways.
 */
async function resizeToJpeg(file, maxWidth, quality) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, maxWidth / bitmap.width);
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();

  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', quality)
  );
  if (!blob) throw new Error('el navegador no pudo procesar la imagen');
  return blob;
}

/**
 * Resizes and uploads every variant of one photo.
 * onVariant(suffix, bytes) is called just before each upload so the caller can
 * report progress.
 * Returns the { id, small, large } record to store on the product.
 */
export async function uploadPhoto(sku, file, onVariant) {
  const id = crypto.randomUUID();
  const urls = {};

  for (const variant of VARIANTS) {
    const blob = await resizeToJpeg(file, variant.maxWidth, variant.quality);
    onVariant?.(variant.suffix, blob.size);
    const objectRef = ref(storage, `products/${sku}/${id}-${variant.suffix}.jpg`);
    await uploadBytes(objectRef, blob, { contentType: 'image/jpeg' });
    urls[variant.suffix] = await getDownloadURL(objectRef);
  }

  return { id, small: urls.small, large: urls.large };
}

/** Removes Storage objects the product document no longer references. */
export async function deleteOrphanPhotos(sku, images) {
  const keep = new Set(
    images.flatMap((img) => [`${img.id}-large.jpg`, `${img.id}-small.jpg`])
  );
  const listing = await listAll(ref(storage, `products/${sku}`));
  for (const item of listing.items) {
    if (!keep.has(item.name)) await deleteObject(item);
  }
}

export async function deleteAllPhotos(sku) {
  const listing = await listAll(ref(storage, `products/${sku}`));
  for (const item of listing.items) await deleteObject(item);
}
