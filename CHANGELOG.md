# Changelog

## 2026-12-15 — MVP built (App #10)

- Scaffold copied from License Key Delivery (App #8): Remix/Vite/Polaris,
  Prisma/Postgres, GDPR compliance webhooks, Shopify API 2026-04,
  esbuild CSS-minify fix. No client_id yet (Partner app pending).
- Default details page: manufacturer, EU responsible person and default
  safety warnings, stored per shop in `GpsrSettings`.
- Apply defaults to products: bulk-writes `gpsr` namespace product
  metafields (fill-empty or overwrite, up to 1,000 products per run).
- Products page: search + Complete/Partial/Missing status; per-product
  edit page with overrides and identifiers (model/batch/serial);
  clearing a field deletes the metafield.
- Theme app block: renders GPSR info from product metafields, hides
  empty fields, renders nothing with no data, styling settings +
  fallback fields.
- Scopes: `read_products,write_products` only.
- Research basis (2026-12-15): GPSR Regulation (EU) 2023/988 applies
  since 13 Dec 2024; Article 19 listing requirements. Competitor free
  plans cap at 10–50 products (GPSRReady 10, GPSR Safety Sync 25,
  Lektoro 25, Complyft 50) — differentiation is free + unlimited.
- Pending (separate steps, Ali's Chrome): GitHub repo + push, Partner
  app + client_id link, Vercel/Neon hosting, dev-store install test,
  portfolio card.
