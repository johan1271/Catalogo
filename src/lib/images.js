import { CLOUDINARY_CLOUD, CLOUDINARY_FOLDER } from '../config.js';

const BASE = CLOUDINARY_CLOUD
  ? `https://res.cloudinary.com/${CLOUDINARY_CLOUD}/image/upload`
  : null;

/**
 * A single photo.
 * @param {string} id     product id (= folder name in Cloudinary)
 * @param {number} n      photo number (1, 2, 3...)
 * @param {number} width  width in pixels that you need
 * @param {boolean} crop  true = crop to 3:4 (for the listing cards)
 */
export function photo(id, n = 1, width = 600, crop = true) {
  if (!BASE) return '/placeholder.svg';
  const transform = crop
    ? `w_${width},ar_3:4,c_fill,g_auto,f_auto,q_auto`
    : `w_${width},c_limit,f_auto,q_auto`;
  return `${BASE}/${transform}/${CLOUDINARY_FOLDER}/${id}/${n}.jpg`;
}

/** srcset so the browser can pick the right size for the screen. */
export function photoSrcset(id, n = 1, widths = [300, 600, 900], crop = true) {
  if (!BASE) return undefined;
  return widths.map((w) => `${photo(id, n, w, crop)} ${w}w`).join(', ');
}

/** Every photo of a product, according to num_fotos. */
export function photos(id, count, width = 1000, crop = false) {
  return Array.from({ length: count }, (_, i) => photo(id, i + 1, width, crop));
}
