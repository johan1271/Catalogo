# Clothing catalog · Astro + Google Sheets + Cloudinary

A static catalog. Products live in a Google Sheet, photos in Cloudinary, and every
garment has a button that opens WhatsApp with the order already written out.

Your sister adds a row, uploads the photos, hits **Publicar** in the sheet's menu,
and a couple of minutes later it is online. She never has to touch code or talk to you.

> **Language convention.** The code is English — variables, functions, files, CSS
> classes. Everything a person reads stays in Spanish: the site copy for shoppers,
> and the spreadsheet headers, menu labels and alerts for whoever runs the shop.

---

## Step 0 · See it working right now

```bash
npm install
npm run dev
```

Open http://localhost:4321. You will see 8 demo products with placeholder images.
Everything works (filters, detail page, size guide, WhatsApp) before you connect anything.

## Step 1 · Add your data

Edit **`src/config.js`**. It is the only required file:

- `WHATSAPP` — your number with country code, digits only. Colombia: `57` + mobile.
- `SITE_NAME`, `SITE_TAGLINE`, `CITY`.

## Step 2 · The Google Sheet

1. Create a new sheet and **name the tab `Productos`** (this matters).
2. File → Import → upload `products-template.csv`, choosing *Replace current sheet*.
3. Delete the 4 example rows once you understand the format.

### The columns

Headers stay in Spanish because they are what the shop owner types into. The code
maps them to English fields in the `COLUMN` object in `src/lib/products.js` — if you
ever rename a header, that is the one place to change.

| Column | What goes in | Example |
|---|---|---|
| `id` | lowercase and hyphens, no accents or spaces. Also the name of the photo folder. **Do not change it after publishing** or you break links you already shared. | `jean-levis-501-azul-001` |
| `nombre` | what the customer sees | `Jean Levi's 501 azul medio` |
| `categoria` | always use the same word, lowercase | `jeans` |
| `marca` | optional | `Levi's` |
| `precio` | numbers only, no `$` or dots | `135000` |
| `precio_antes` | optional. If it is higher than `precio`, the discount badge shows up | `180000` |
| `tallas` | comma separated | `28, 30, 32` or `S, M, L` |
| `num_fotos` | how many photos you uploaded to the folder | `3` |
| `nota_talla` | optional, and the single best way to avoid returns | `Talla pequeño, pide una más` |
| `descripcion` | optional, condition of the garment and materials | |
| `activo` | `SI` to show it. Anything else hides it | `SI` |

**Add dropdown lists** to `categoria`, `marca` and `activo`: select the column →
Data → Data validation → List of items. That is what stops you from ending up with
"Jeans", "jeans" and "Jean" as three different categories.

### Publish the sheet as CSV

File → Share → **Publish to web** → `Productos` tab → format **CSV** → Publish.
Copy the URL it gives you and paste it into `SHEET_CSV_URL` in `src/config.js`.

> Careful: a published sheet is public to anyone with the link. Do not put costs,
> suppliers or customer data in it. If you need that, put it on another tab — only
> the one you pick gets published.

Run `npm run dev` again: you should see your own products now.

### New categories

If you invent a category (`chaquetas`, `bolsos`), add it to the `GUIDE_BY_CATEGORY`
map in `src/lib/products.js` so it gets the right size table (`footwear`, `top` or
`bottom`). If you don't, it falls back to `top` — nothing breaks, it just shows the
wrong table.

## Step 3 · The photos in Cloudinary

1. Create a free account at cloudinary.com and copy your **Cloud name** from the dashboard.
2. Paste it into `CLOUDINARY_CLOUD` in `src/config.js`.
3. In Media Library, create the `productos` folder (this is `CLOUDINARY_FOLDER`).
4. One subfolder per garment, named with the exact `id`, and numbered photos:

```
productos/
  jean-levis-501-azul-001/
    1.jpg     ← this is the one shown in the listing
    2.jpg
    3.jpg
  blusa-zara-lino-blanca-002/
    1.jpg
    2.jpg
```

Names have to be `1.jpg`, `2.jpg`... lowercase and with the `.jpg` extension.
That is the only discipline the system asks for, and in exchange nobody has to
copy long URLs into the sheet: `num_fotos` is enough.

Cloudinary handles the rest — it serves WebP or AVIF, at the exact size each screen
needs. That 4 MB phone photo reaches the customer as roughly 40 KB.

**Tip**: upload photos straight off the phone. Don't crop or compress them by hand;
Cloudinary does the 3:4 crop with `g_auto`, which centers on what matters.

## Step 4 · Put it online

Push the folder to a GitHub repo, then in **Cloudflare Pages** (or Netlify):

- Framework preset: **Astro**
- Build command: `npm run build`
- Output directory: `dist`

Connect your domain from the dashboard. It is the only real cost of the project:
about 10–15 USD a year.

## Step 5 · The "Publicar" button for your sister

Because the site is static, a new row does not show up until it is rebuilt.
This hands her the control without her depending on you:

1. In Cloudflare Pages: Settings → Builds & deployments → **Deploy hooks** → create
   one and copy the URL. (In Netlify: Site settings → Build & deploy → Build hooks.)
2. In the sheet: Extensions → **Apps Script**. Delete whatever is there and paste the
   contents of `scripts/publish.gs`.
3. Replace `BUILD_HOOK` with the URL from step 1. Save.
4. Reload the sheet. A **🛍 Catálogo** menu appears with:
   - *Publicar cambios en la web*
   - *Revisar la hoja antes de publicar* — warns about duplicate ids, empty prices, etc.
   - *Copiar id sugerido de la fila activa* — builds the `id` from name and brand

The first time, Google will ask for permissions: that is normal, it is your own script.

## Step 6 · The photo uploader at /admin

Uploading by hand means creating a folder named exactly like the product id and
naming files `1.jpg`, `2.jpg`… and on a Cloudinary account with dynamic folders the
delivery URL comes from the **public ID**, not from the folder you see in the panel.
Get that wrong and the panel looks organised while every image 404s.

`/admin` removes the whole problem: she picks the garment from a list, drags the
photos, and the server decides the public ID. She cannot name anything wrong.

### How it works

```
src/pages/admin.astro     the uploader UI (in Spanish — she uses it)
functions/api/sign.js     signs the upload, builds public_id = productos/<id>/<n>
functions/api/publish.js  calls the deploy hook so the catalog rebuilds
functions/api/_shared.js  method guard + token check
```

The browser uploads **straight to Cloudinary**; the file never passes through the
Function. The API secret stays server-side and is only used to sign.

The uploader never sends a public ID — it sends a product id and a photo number, and
`sign.js` builds the public ID from them. So a caller cannot aim an upload at some
other asset: ids are validated against `^[a-z0-9]+(-[a-z0-9]+)*$`, which rejects
slashes, `../`, capitals and accents, and the photo number must be 1–12.

Uploads use `overwrite` and `invalidate`, so replacing photo 1 replaces it *and*
purges the CDN copy. Without `invalidate` she would swap a photo and keep seeing the
old one for hours.

### Environment variables

In **Cloudflare Pages → Settings → Environment variables**. Encrypt the last three.

| Variable | Where it comes from |
|---|---|
| `UPLOAD_TOKEN` | you invent it — long and random. It is the password the page asks for |
| `CLOUDINARY_CLOUD` | Cloudinary dashboard, same value as `CLOUDINARY_CLOUD` in `src/config.js` |
| `CLOUDINARY_FOLDER` | must match `CLOUDINARY_FOLDER` in `src/config.js` (`productos`) |
| `CLOUDINARY_API_KEY` | Cloudinary dashboard |
| `CLOUDINARY_API_SECRET` | Cloudinary dashboard — **never** commit this |
| `DEPLOY_HOOK_URL` | the deploy hook from step 5 |

For local work, copy `.dev.vars.example` to `.dev.vars` (gitignored) and run:

```bash
npm run dev:admin      # astro build + wrangler pages dev dist
```

`astro dev` alone does **not** serve `functions/`, so `/api/sign` 404s there. Use
`dev:admin` whenever you touch the uploader.

### Lock it down

`UPLOAD_TOKEN` is a second lock, not the main one. Put **Cloudflare Access** in front
of both paths — Zero Trust → Access → Applications, free for a small team:

```
/admin*     → allow only her email and yours
/api/*      → the same policy
```

Protecting only `/admin` is not enough. The page is a static file with no secrets in
it, but `/api/sign` is what issues upload credentials, so that is the path that
actually matters.

### Her flow

1. Add the row in the sheet (menu *Copiar id sugerido* fills in the `id`).
2. Open `/admin`, type the password, pick the garment.
3. Drag the photos, reorder so the cover is first, press **Subir**.
4. The page verifies each photo answers on its real URL and tells her the number to
   write in `num_fotos`.
5. Fill in `num_fotos` and `activo`, then press **Publicar** — on the page or from
   the sheet menu, they do the same thing.

Step 4 is the point of the tool: it does not just claim success, it re-fetches every
uploaded photo at the URL the catalog will request and shows ✓ or ✗ per photo.

## Step 7 · Write her the instructions

Create a second tab called `Cómo agregar` in the same sheet and paste this
(in Spanish, since she is the one reading it):

```
1. Sube las fotos a Cloudinary: carpeta productos/ → nueva carpeta con el id →
   arrastra las fotos y renómbralas 1.jpg, 2.jpg, 3.jpg
2. En la pestaña Productos, agrega una fila al final.
3. Llena el id igual al nombre de la carpeta, y num_fotos con cuántas subiste.
4. Escribe SI en la columna activo.
5. Menú 🛍 Catálogo → Revisar la hoja → si todo está bien, Publicar.
6. Espera 2 minutos y revisa la página.

¿Se agotó algo? Cambia activo de SI a NO y publica. No borres la fila.
```

---

## What lives in each file

```
src/config.js              everything you normally edit
src/lib/products.js        reads the sheet, cleans the data, builds the filters
src/lib/images.js          builds the Cloudinary URLs
src/data/demo.js           example products for developing without the sheet
src/data/sizes.js          the three size tables
src/pages/index.astro      catalog and filters
src/pages/product/[id].astro    detail page, size picker and WhatsApp button
src/pages/admin.astro      the photo uploader (noindex, behind Cloudflare Access)
src/components/            card and size-guide modal
functions/api/             Cloudflare Pages Functions used only by /admin
scripts/publish.gs         the Apps Script behind the sheet's menu
```

URLs are English too: the detail route is `/product/<id>/` and the filters are
`?category=…&size=…&brand=…`. The route comes from the folder name under
`src/pages/`, and the filter keys are the keys of `state` in `src/pages/index.astro`.

## Details already taken care of

- **The WhatsApp button is locked until they pick a size.** That way you don't get
  "hi I'm interested" messages that never say what, or in which size.
- **The message includes the product link**, so you see the exact photo.
- **Filters are stored in the URL** (`?category=jeans&size=M`), which means you can
  send someone an already-filtered link.
- **`noindex`** on every page, as requested. If you ever want SEO, remove that tag
  from `src/layouts/Base.astro` and Astro already gives you indexable HTML, with
  nothing else to change.
- If the sheet cannot be read, **the build fails instead of publishing an empty
  catalog**. That is deliberate: you would rather see an error than a blank shop.

## When to switch tools

This comfortably handles a few hundred products and one person uploading. If you
end up needing real inventory, several people editing at once, or a cart, the next
step is **Supabase** (same data shape, you only change `src/lib/products.js`) or a
CMS like **Decap**. You don't have to rebuild the site.
