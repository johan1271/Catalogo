# Clothing catalog · Astro + Firebase

A static catalog for a clothing shop. No cart: the customer browses and finishes the
purchase over WhatsApp. Products live in Firestore, photos in Firebase Storage, and
the shop owner manages everything from an admin panel at `/admin`.

> **Language convention.** The code is English — variables, functions, files, CSS
> classes, docs. Everything a person reads stays in Spanish: the site copy for
> shoppers and the admin panel for whoever runs the shop.

## How it fits together

```
Firestore ──┐
            ├─→ npm run build (Astro) ─→ static HTML ─→ Cloudflare Pages
Storage ────┘                                               │
                                                            ├─ /            catalog
Firebase Auth ─→ /admin (browser) ─→ writes to Firestore    ├─ /product/SKU detail
                                  └─→ uploads to Storage    └─ /admin       panel
```

**The catalog is read at build time, not in the browser.** Visitors trigger zero
Firestore reads, pages load instantly, and the site stays up even if Firebase is
down. The cost is that a change is only visible after a rebuild — that is what the
**Publicar** button is for.

The admin panel is the opposite: it talks to Firestore and Storage live, straight
from the browser, so edits show up immediately for the person editing.

---

## Step 0 · Run it locally

```bash
npm install
npm run dev          # catalog only
npm run dev:admin    # catalog + /api/* (needed for the Publicar button)
```

`astro dev` does not serve the `functions/` directory, so `/api/publish` 404s under
`npm run dev`. Everything else in the panel — login, CRUD, uploads — works there,
because it goes straight to Firebase.

Open the panel at **`http://localhost:8788/admin/`** with `dev:admin`. Use
`localhost`, not `127.0.0.1`: Firebase authorises `localhost` by default.

## Step 1 · The Firebase project

In the [Firebase console](https://console.firebase.google.com):

1. **Firestore Database** → Create database → production mode, a nearby region.
2. **Storage** → Get started. Cloud Storage requires the **Blaze** plan on new
   projects. Blaze has a free allowance, but set a **budget alert and a spending
   limit** so a mistake cannot cost you money.
3. **Authentication** → Sign-in method → enable **Email/Password**, then create the
   admin user under Users. There is no sign-up flow in the panel by design.

## Step 2 · Point the site at it

Copy the web config from Project settings → General → Your apps → Web app into
`FIREBASE_CONFIG` in **`src/config.js`**, along with `SITE_NAME`, `WHATSAPP` and
`CITY`.

That config is **public by design** — it is not a credential. What protects your data
is the security rules, not hiding these values.

## Step 3 · Publish the security rules

Paste `firestore.rules` into Firestore → Rules, and `storage.rules` into Storage →
Rules. Both need **Publish**; production mode denies everything until you do.

Both files restrict writes to **specific email addresses**:

```
request.auth != null && request.auth.token.email in ['you@example.com']
```

Checking only `request.auth != null` would not be enough. The web API key is public,
so anyone could call `createUserWithEmailAndPassword`, sign themselves in, and then
write. When you add a second admin, add the email in **three** places:
`firestore.rules`, `storage.rules`, and the `ADMIN_EMAILS` variable.

## Step 4 · Cloudflare Pages

Push to GitHub, then Workers & Pages → Create → **Pages** → Connect to Git.

| Field | Value |
|---|---|
| Framework preset | Astro |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | empty (the repo root is the project root) |

It has to be **Pages**, not a Worker. The `functions/` directory convention is a
Pages feature; a Worker ignores it and `/api/publish` would not exist. Pages also has
deploy hooks, which the Publicar button needs.

Every push to `main` triggers a build. The free plan allows **500 builds/month**, and
pushes and Publicar clicks share that counter. Put `[CI Skip]` in a commit message to
skip a build.

## Step 5 · Environment variables

Settings → Environment variables, Production. These are only used by `/api/publish` —
there is no Firebase secret anywhere in this project.

| Variable | Value |
|---|---|
| `FIREBASE_API_KEY` | same `apiKey` as in `src/config.js`; used to validate ID tokens |
| `ADMIN_EMAILS` | comma-separated, must match the rules files |
| `DEPLOY_HOOK_URL` | Settings → Builds & deployments → Deploy hooks |

Variables do not apply until you redeploy, and they are per-environment: set them for
Preview too if you test on branches.

For local work, copy `.dev.vars.example` to `.dev.vars` (gitignored).

## Step 6 · Lock down /api

The panel has its own Firebase login, so Access is a second layer rather than the
only one. It is still worth adding, because it keeps `/api/publish` out of reach of
the open internet:

Zero Trust → Access → Applications → Self-hosted, one application per path:

```
/admin*  → allow only the admin emails
/api/*   → the same policy
```

Verify with:

```bash
curl -si https://your-domain.com/api/publish -X POST \
  -H "content-type: application/json" -d '{}' | head -5
```

You want a **302 to the Cloudflare Access login**. A `400` or `401` means the request
reached the Function and Access is not covering that path.

---

## The data model

Collection `products`, **document id = SKU**. The SKU is the identifier for
everything internal, so there is no second id to keep in sync.

| Field | Type | Notes |
|---|---|---|
| `name` | string | what the customer sees |
| `description` | string | condition, materials |
| `price` | number | `135000` — no separators, no symbol |
| `priceBefore` | number | `0`, or higher than `price` to show the discount badge |
| `category` | string | lowercase; selects the built-in size table |
| `brand` | string | optional, drives the brand filter |
| `sizes` | string[] | `['28','30','32']`; empty means one size |
| `stock` | number | `0` shows the garment as **Agotado** |
| `images` | object[] | `[{ id, small, large }]` Storage URLs, in display order |
| `sizeGuideUrl` | string | optional; overrides the built-in table |
| `active` | boolean | `false` hides it from the catalog |
| `createdAt` / `updatedAt` | number | epoch ms; `createdAt` orders the catalog |

A product needs `active: true` **and at least one photo** to be published. Categories
map to one of three built-in size tables (`top`, `bottom`, `footwear`) through
`GUIDE_BY_CATEGORY` in `src/lib/products.js`. Add new categories there; unknown ones
fall back to `top`.

## Her flow

1. Open `/admin`, sign in.
2. **+ Nueva prenda** → fill in the fields → drag the photos → Guardar.
3. Repeat for as many garments as needed.
4. **Publicar en la web** once, at the end. In 1–2 minutes it is live.

Publishing is deliberately manual and batched: if every save triggered a build, 20
edits would burn 20 of the 500 monthly builds.

To mark something sold out, set `stock` to 0 and publish. To hide it entirely,
uncheck *Publicada*. Neither deletes anything.

## Decisions already settled

- **Photos are resized in the browser before upload.** Storage serves files exactly
  as uploaded — it does not transform anything. The panel produces two JPEGs per
  photo (1400px and 600px) with canvas, which keeps a 4 MB phone photo down to a few
  hundred KB. It never upscales a small original.
- **EXIF orientation is honoured** via `createImageBitmap(file, { imageOrientation:
  'from-image' })`. Without it, phone photos upload sideways.
- **Storage paths use a UUID per photo**, not an index: `products/<SKU>/<uuid>-large.jpg`.
  Reordering photos therefore re-uploads nothing — order lives in the Firestore array.
  Saving also deletes objects the document no longer references.
- **The build uses `getDocsFromServer`, not `getDocs`.** On a connection or rules
  failure the Firestore SDK silently drops to offline mode and `getDocs` resolves with
  an *empty* snapshot, which is indistinguishable from "no products". At build time we
  want a hard failure instead.
- **An empty collection is not a build failure.** A connection problem fails the
  build; having nothing to publish yet just prints a warning and renders an empty
  catalog — otherwise you could never build the site to reach `/admin` and create the
  first product.
- **The WhatsApp button stays disabled until a size is picked**, so you do not get
  "hola me interesa" messages that never say what or which size. The message includes
  the product link and SKU.
- **Filters live in the URL** (`?category=jeans&size=M`), so a filtered view is
  shareable.
- **`noindex` on every page.** For SEO, remove that tag from `src/layouts/Base.astro`;
  Astro already emits indexable HTML.

## What lives in each file

```
src/config.js                 site name, WhatsApp, Firebase config
src/lib/firebase.js           shared app instance
src/lib/products.js           build-time Firestore read, data model, filters
src/data/sizes.js             the three built-in size tables
src/pages/index.astro         catalog and filters
src/pages/product/[sku].astro detail, size picker, WhatsApp button
src/pages/admin.astro         the CRUD panel (noindex, behind Access)
src/components/               product card and size-guide modal
functions/api/publish.js      validates the ID token, calls the deploy hook
functions/api/_shared.js      method guard and JSON helpers
firestore.rules storage.rules paste these into the Firebase console
```

## Not built yet

From the project plan: **Tailwind** (the styles are hand-written CSS with a design
token system in `src/styles/global.css`), inventory history and stock alerts, and the
WhatsApp Business API integration.

## When to switch tools

This handles a few hundred products and one person editing comfortably. Firestore and
Auth stay inside the free tier at low traffic; Storage runs on Blaze with a budget
cap. If you need several people editing at once, real inventory movements, or a cart,
the next step is Cloud Functions for server-side logic — the data model does not have
to change.
