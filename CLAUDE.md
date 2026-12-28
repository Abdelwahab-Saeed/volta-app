# Volta frontend

React 19 + Vite 7 + Tailwind 4 storefront for Volta, Arabic (RTL) and English. State in zustand stores
(`src/stores`), forms with react-hook-form, translations with i18next (`src/locales/{ar,en}.json`).
The API is the separate `volta-back` repo; its `docs/offers-and-money.md` explains money, offers and checkout.

## Commands
- Setup: `npm ci && cp .env.example .env` (point `VITE_API_URL` at a running backend)
- Dev: `npm run dev` · Build: `npx vite build` (app only; `npm run build` also writes the sitemap and prerendered
  pages from the API in `.env`, so it fails when that API is down) · Lint: `npx eslint <files>`
- `src/pages/Checkout.jsx` has two known lint errors from before (unused `trackEvent`, `error`).

## Rules that are easy to break
- **Never compute offer prices or write offer texts here.** Offers come display-ready from the API
  (`offer.display.summary`, `display.type_label`, prices, `offer.purchase`) and prices for a selection come from
  `GET /offers/{id}/quote`. Pages that show offer texts refetch when the language changes.
- Offer cards and the offer page don't show `display.type_label` (the owner wants clean offer images); under the
  buy button the offer page shows `OfferTrustBadges`.
- **Offers are bought directly** on `/checkout/offer/:id?sets=&product_id=` (`OfferCheckout.jsx`), never through the
  cart. The selection lives in the URL so back/refresh keep it. The offer checkout sends `expected_total` (handle 409 by
  showing the new quote) and an `Idempotency-Key` kept in sessionStorage.
- **Online payment (Paymob)**: an order response with `payment` means "pay first": `goToPayment()` (`src/lib/payment.js`)
  sends the customer to Paymob, who returns to `/payment/result`. Only our API says whether it is paid, never the
  address Paymob adds to; Purchase is sent there, once. The option shows when `/api/settings` has `online_payment: true`.
- Both checkouts send an `Idempotency-Key` (`src/lib/idempotency.js`) and `expected_total`; on a 409 they show the server's totals.
- Cart prices use `product.final_price` (the API sends `discount_price: 0`, not null, when there is no discount).
  Shipping mirrors the backend: product shipping × quantity; 0 = free shipping (there is no fixed fee).
- Product lists follow the admin's display order: send no `sort` for it ("الترتيب المقترح", the default) and
  `sort=asc|desc` only when the customer picks a price sort. The price filter (`components/products/PriceFilter`)
  takes its bounds from the API's `price_range`, never a fixed range; the API filters on the final price.
- Guest cart items have `local-` ids; on login `fetchCart` merges them into the account cart (`POST /cart/merge`)
  instead of replacing them. Logout clears the cart (App.jsx auth subscription).
- Meta Pixel (`src/lib/pixel.js`): each event is sent once from the browser; a Conversions API Gateway in Meta copies
  it server side. Purchase passes `eventID` = order id because the backend also sends Purchase with that id. Don't
  add backend copies of other events. Codeless rules in Events Manager (Event Setup Tool) also create events: one
  once turned every "شراء الآن" click into a Purchase, so check there first when counts look doubled.
  Product events use `productEventData()`: `content_ids` = the product id as a string and `value` = `final_price`,
  matching `g:id` / `sale_price` in the backend's Meta catalog feed. Don't switch the id to a SKU or slug on one side only.
- Microsoft Clarity (`src/lib/clarity.js`, `VITE_CLARIFY_PROJECT_ID`): `trackPageView`/`trackEvent` in `pixel.js` forward
  every event name to it. Don't call Clarity from pages. Its events carry no data.
- Colours: brand only — `primary` (navy), `secondary` (blue), `secondary-on-dark` (blue on navy). Green only for
  savings/free, red only for problems. Offers without an image use `OfferPlaceholder`.
- Layout must work in RTL and LTR: use `start`/`end`/`ms`/`me` utilities and `rtl:`/`ltr:` variants, not left/right.
- Every user-facing string goes through `t()` with keys in both `ar.json` and `en.json`.
- **Contact details (hotline, WhatsApp, email) are admin settings**: read them with `useContact()` (or
  `contactInfo(settings)` from `src/lib/contact.js` outside React), which gives display text and `tel:` /
  `wa.me` / `mailto:` links. Never write a number or the email in code or in locale texts; texts take it as a
  `{{phone}}` value.
- **SEO** (`src/lib/seo.js` is the single source, shared by the app, `vite.config.js` and `scripts/seo/build.mjs`):
  - Every page sets its tags with `useSeo` (title, description, canonical, JSON-LD) or `<PageSeo>` for fixed texts;
    pages with no search value (cart, checkout, account, auth, search) pass `noindex`.
  - Product, category and article URLs are `/{type}/{id}-{slug}` (`productPath`/`categoryPath`/`postPath`, slug from
    the API). Always link through those helpers. Pages read the id with `idFromParam` and redirect to the
    canonical URL with `state: { canonicalRedirect: true }`, which PixelTracker skips (no double PageView).
  - `index.html` tags between `<!--seo:start-->`/`<!--seo:end-->` are generated; don't write tags there.
    `npm run build` runs `vite build` and then `scripts/seo/build.mjs` (also `npm run seo:build`, and hourly from
    cron on the server), which writes `dist/sitemap.xml` and prerendered `dist/_seo/*.html` from the live API;
    Apache serves those (docs/SERVER-RUNBOOK.md step 5). Anything a crawler needs must be in what that script
    renders, not only in React. Never commit a `public/sitemap.xml` (it is gitignored): Vite would ship it on
    every build and it goes stale. `<lastmod>` is each record's `updated_at`; list pages take their newest item.
  - Admin texts (product/offer descriptions, articles, the About page) use a small format rendered by `RichText`
    (`src/lib/richText.js`): `##` headings, `-` lists, `**bold**`, `[text](/product/12)`. Never
    `dangerouslySetInnerHTML` them. The About page's image and text come from `GET /api/about` (admin "صفحة من نحن").
  - Arabic is the default language; the browser language is ignored on purpose (only a choice stored by the
    language switcher switches to English). Keep `index.html`'s bootstrap script and `src/i18n.js` in sync.
- Home page sections live in `src/components/home` and share `SectionHeading` and `Reveal`. Partners & clients,
  certificates and team come from the admin (`/api/partners`, `/api/certificates`, `/api/team`) and hide themselves
  when empty. Keep motion behind `prefers-reduced-motion` (see the `.reveal` / `.marquee-*` rules in `index.css`).

## Git
Don't push to `main` directly; work on a branch and open a PR. Offers/cart/checkout changes must ship together with
the matching `volta-back` branch.
