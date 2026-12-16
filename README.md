# GPSR Product Safety — free Shopify app

Show the EU GPSR product safety information on every product page:
manufacturer, EU responsible person, product identifiers and safety
warnings. **Free and unlimited products** — no product caps, no paid
tier.

## Why this exists

Since **13 December 2024**, the EU General Product Safety Regulation
(Regulation (EU) 2023/988 — "GPSR") applies to consumer products sold
to EU customers, including online/distance sales. Article 19 requires
every online offer to clearly and visibly show, before purchase:

- **(a) Manufacturer** — name, registered trade name or trademark, plus
  postal address and electronic (email) address;
- **(b) EU responsible person** — name, postal and electronic address,
  when the manufacturer is not established in the EU (the EU importer,
  an authorised representative appointed in writing, or an EU
  fulfilment provider);
- **(c) Product identification** — a picture of the product (already on
  the product page), its type/model and any other identifier such as
  batch or serial number;
- **(d) Warnings and safety information** — in a language consumers in
  the EU country of sale can easily understand.

Most GPSR apps on the Shopify App Store cap their free plans at
10–50 products (checked 2026-12-15: GPSRReady free up to 10 products,
GPSR Safety Sync and Lektoro free up to 25, Complyft free up to 50;
paid plans roughly $9–20/month). This app does the display job with no
caps: unlimited products, free forever.

## What it does

- **Default details page** — enter manufacturer, EU responsible person
  and default safety warnings once.
- **Apply defaults to products** — writes the defaults onto up to 1,000
  products per run as standard product metafields (namespace `gpsr`).
  Fill-empty mode by default, so per-product overrides survive; optional
  overwrite mode.
- **Products page** — search products, see Complete / Partial / Missing
  GPSR status, and edit per-product overrides including identifiers
  (model / batch / serial). Clearing a field removes it from the
  storefront.
- **Theme app block** — add "GPSR Product Safety" to the product
  template in the theme editor. Renders neatly from the metafields
  (no server call, so it works even if the app server is down), hides
  empty fields, renders nothing when a product has no details, and has
  merchant styling options (labels, colors, corner radius, optional
  SKU, optional collapsible display — expanded by default, since GPSR
  information should stay clearly visible before purchase) plus fallback fields for products without metafields.
- **Home coverage stats** — complete / partial / missing counts.

Scopes are minimal: `read_products` (list/search products and their GPSR
status) and `write_products` (save GPSR metafields). No order or
customer data is touched. GDPR compliance webhooks
(`customers/data_request`, `customers/redact`, `shop/redact`) are wired;
the app stores only the merchant's own default details, erased on
`shop/redact`.

## Honest caveat

This app helps you **display** the information GPSR Article 19 asks
for. It is **not legal advice** and does not make a product compliant
by itself: you must appoint a real EU responsible person where one is
required, provide warnings in the right language(s) for the countries
you sell to, and verify your obligations for your product category
(some categories have sector-specific rules on top of GPSR).

## Setup

1. Install the app and open **Default details**; fill in manufacturer,
   EU responsible person and default warnings; save.
2. Click **Apply defaults to products**.
3. Open **Products** and fix anything partial/missing; add identifiers
   per product where needed.
4. In the theme editor, add the **GPSR Product Safety** block to the
   product template and style it.

## Development

```bash
npm install
# Link to the Partner app once it exists (shopify.app.toml intentionally
# carries no client_id until the Partner app is created):
npx @shopify/cli@latest app config link
npm run dev
```

Set the environment variables described in `.env.example`
(`SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET`, `SHOPIFY_APP_URL`, `SCOPES`,
`DATABASE_URL` — Postgres).

## Hosting

See **HOSTING.md** — Vercel + Neon Postgres, the same pattern as the
other Digitrix apps. Build command:
`npx prisma generate && npx prisma migrate deploy && npm run build`.

## Tech

Remix (Vite) + Polaris + Prisma/Postgres, Shopify API 2026-04,
`@shopify/shopify-app-remix`. CSS is minified with esbuild (see
`vite.config.ts`) because lightningcss cannot parse Polaris's
custom-media rules.

---

## Built by Muhammad Ali Haider Khan

Senior Full Stack Developer & WordPress expert from Karachi — founder of [Digitrix](https://digitrix.net) and [ToolsVato](https://toolsvato.com). 48+ live projects (24 WordPress/Shopify + 24 JavaScript/MERN), 10 free Shopify apps.

Hire me / see the full portfolio: [alihaiderdev.netlify.app](https://alihaiderdev.netlify.app/?utm_source=github&utm_medium=referral)
