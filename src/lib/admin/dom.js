/** Tiny DOM helpers shared by the admin panel. */

export const el = (id) => document.getElementById(id);

export const show = (id, on) => {
  el(id).hidden = !on;
};

/**
 * Clones the single root element of a <template>.
 *
 * Cloning beats document.createElement here because Astro stamps its scoping
 * attribute on template contents at build time, so the clone keeps matching the
 * component's scoped <style>. Elements built from scratch never do.
 */
export function fromTemplate(id) {
  return el(id).content.firstElementChild.cloneNode(true);
}
