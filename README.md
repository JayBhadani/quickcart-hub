# QuickCart Hub

Two products in one codebase, built for the B-Power technical assessment:

| | What | Where |
|---|---|---|
| **Task 1** | Quick-commerce **price comparison** (Blinkit / Zepto / Swiggy Instamart) | `/compare` |
| **Task 2** | **Multi-vendor marketplace** with customer, vendor and admin roles | `/shop`, `/vendor`, `/admin` |
| **Task 3** | PostgreSQL schema, REST API, auth, roles, validation | `src/server`, `src/app/api` |
| **Task 4** | AI-assisted development, GitHub, CI, env handling, deployment | this README |

**Live demo (Vercel + Neon Postgres):**

- Task 1, price comparison: https://quickcart-hub-tan.vercel.app/compare
- Task 2, marketplace: https://quickcart-hub-tan.vercel.app/shop
- Demo logins are listed on the [home page](https://quickcart-hub-tan.vercel.app/) and under [Demo accounts](#demo-accounts).

**Stack:** Next.js 16 (App Router, React 19, TypeScript) · Tailwind CSS 4 · PostgreSQL with Drizzle ORM · Python pipeline (requests, BeautifulSoup, Playwright).

> The prices shown in the deployed demo come from **recorded fixtures**, not live scraping. See [Data collection](#task-1-how-price-data-is-collected) for why, and for how live sources plug in.

---

## Run it locally

```bash
npm install
npm run dev          # http://localhost:3000
```

No database setup is needed: without `DATABASE_URL` the app uses **PGlite** (real Postgres compiled to WASM, stored in `./.pglite`). Migrations and demo data are applied on first start.

To use Supabase / Neon / any Postgres, copy `.env.example` to `.env.local` and set `DATABASE_URL` and `SESSION_SECRET`.

### Demo accounts

All use the password `Demo@1234`.

| Role | Email |
|---|---|
| Admin | `admin@quickcart.test` |
| Vendor (approved) | `freshmart@quickcart.test`, `dailyneeds@quickcart.test` |
| Vendor (pending approval) | `farmfresh@quickcart.test` |
| Customer | `customer@quickcart.test` |

### Commands

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js dev server / production build / production server |
| `npm test` | 10 integration tests against an in-memory Postgres |
| `npm run typecheck`, `npm run lint` | TypeScript and ESLint |
| `npm run pipeline` | Run the Python price pipeline → `data/prices.json` |
| `npm run pipeline:test` | 13 Python unit tests |
| `npm run db:generate` | Create a new SQL migration after editing `schema.ts` |

---

## Task 1: price comparison

Features on `/compare`:

- Search by product name, brand or category
- Product name and image, price on each platform, MRP and discount %
- Stock status and delivery time per platform
- **Lowest available price highlighted** (out-of-stock prices are never "lowest")
- Platform name and last-updated time
- Filter by platform, category, max price, in-stock only; sort by price, discount or price gap
- **Basket comparison:** add several items and see which app is cheapest for the whole list, and which apps are missing an item

The five sample products from the brief (Amul Milk, Tata Salt, Aashirvaad Atta, Fortune Oil, Maggi) are in the data with the same Blinkit and Zepto prices, and a test asserts it.

### Task 1: how price data is collected

Code: [`pipeline/`](pipeline) (Python).

```
extract ──► validate ──► match to catalog ──► data/prices.json ──► product_prices table
(per source)  (sanity)    (pack size + brand     (pipeline output)    (upsert in the app)
                           + title similarity)
```

**1. Extract.** One class per platform in `qc_pipeline/sources/`. Each is split into a *transport* (gets raw payloads) and a *parser* (payload → rows). The parser is identical for fixtures and for live responses, so the tests cover the real parsing code.

| Source | Payload type | Technique |
|---|---|---|
| Blinkit | Paginated JSON, prices as text (`"₹34"`) | JSON parsing, follows `next_page` |
| Zepto | Nested "widget" JSON, prices in paise | JSON parsing, skips non-product widgets |
| Instamart | Server-rendered HTML | BeautifulSoup with CSS selectors |

For JavaScript-rendered sites the live transport (`sources/browser.py`) opens the public search page in **Playwright** and reads the site's own JSON/XHR responses instead of scraping rendered HTML. JSON is far more stable than CSS class names.

**2. Pagination, rate limits, errors** (`http.py`, `sources/base.py`)

- Rate limiter: at most one request every 2–3 seconds per source
- Retries with exponential backoff on network errors and 5xx
- `robots.txt` is checked before any live request
- **403 / 429 / CAPTCHA page → the source stops and reports `blocked`.** The pipeline does not solve CAPTCHAs, rotate proxies or use stealth plugins.
- One failing source never stops the others; each run writes a per-source report (status, pages, listings, rejected rows)

**3. Validate** (`normalize.py`). Prices become integer paise. Rows are rejected when price > MRP or the discount is over 90 %, which catches rupees-sent-as-paise bugs (the Zepto fixture contains one on purpose).

**4. Product matching** (`matching.py`). The same item has a different title on every app ("Amul Taaza Toned Fresh Milk" vs "Amul Taaza Homogenised Toned Milk"). A listing matches a catalog item only if:

1. pack size is equal after unit conversion (`500 ml` = `0.5 l`, `1 ltr` = `1 Litre`)
2. the brand appears in the title
3. similarity ≥ 0.5, where similarity = 0.7 × token overlap (Jaccard) + 0.3 × character similarity

So "Colgate Strong Teeth 100 g" does not match the 200 g item, and "Lay's Magic Masala" does not match "Lay's Classic Salted". Unmatched listings are kept in the output and shown on `/compare/pipeline`.

**5. Scheduled refresh.** [`.github/workflows/refresh-prices.yml`](.github/workflows/refresh-prices.yml) runs the pipeline every 6 hours and commits `data/prices.json` only when a price, stock flag or match changed. On the next deploy the app sees the newer file and upserts it. An admin can also trigger `POST /api/compare/import`.

### About live data and anti-bot protection

The brief mentions getting past Cloudflare and CAPTCHAs, and also says data must come from **permitted sources**. This project follows the second one. Defeating a site's bot protection breaks its terms of service and is not something to ship in a company's product. What is built instead:

- the full pipeline (parsing, pagination, validation, matching, scheduling), runnable today on fixtures shaped like real responses
- a live mode (`--mode live`) that behaves like a polite browser and **stops** when it is blocked

For production, the right sources are, in order: an official partner / affiliate feed from the platform, a licensed third-party price-data API, or (for the marketplace's own vendors) first-party data. Any of them drops in as a new `Source` class; nothing else changes.

---

## Task 2: multi-vendor marketplace

**Customer** (`/shop`): product listing and detail pages, search, category filter, sorting, pagination, cart (saved in the browser), checkout form, order history with per-vendor status.

**Vendor** (`/vendor`): register a store (starts as *pending*), add / edit / delete products, set price and stock, hide or show a product, see orders, move them through *accepted → shipped → delivered* or cancel.

**Admin** (`/admin`): see all vendors, approve or reject them, hide or delete any product, manage categories, see every order with its vendor split, settle payouts.

### Bonus: order splitting, commission, settlement

Implemented in [`src/server/services/orders.ts`](src/server/services/orders.ts) and [`admin.ts`](src/server/services/admin.ts).

- **Vendor-wise order splitting.** One checkout creates one `orders` row and one `vendor_orders` row per vendor. Each vendor sees and manages only its own part. The parent order status is derived from its sub-orders.
- **Commission.** Each vendor has a rate in basis points (1000 = 10 %). When an order is placed, a `commissions` row stores the rate, the commission and the vendor payout for that sub-order, so later rate changes do not rewrite history. `commission = round(subtotal × rate)`, `payout = subtotal − commission`.
- **Settlement.** Only *delivered* sub-orders are payable. The admin sees payable / waiting / settled per vendor and marks a vendor as paid, which settles those rows exactly once.
- **Stock safety.** Stock is reserved with `UPDATE inventory SET quantity = quantity - n WHERE quantity >= n` inside the checkout transaction, so two customers cannot buy the last unit. If any line fails, the whole order rolls back. Cancelling a sub-order restores its stock.
- **Payments** are mocked: UPI / card are marked paid immediately; cash on delivery becomes paid when the order is delivered.

---

## Task 3: backend and database

### Schema

13 tables. Source: [`src/server/db/schema.ts`](src/server/db/schema.ts) · SQL: [`drizzle/0000_init.sql`](drizzle/0000_init.sql).

```mermaid
erDiagram
    users ||--o| vendors : "owns (role = vendor)"
    users ||--o{ orders : places
    vendors ||--o{ products : sells
    categories ||--o{ products : groups
    products ||--|| inventory : "stock"
    orders ||--|{ vendor_orders : "split per vendor"
    vendors ||--o{ vendor_orders : fulfils
    vendor_orders ||--|{ order_items : contains
    orders ||--|{ order_items : contains
    products ||--o{ order_items : "bought as"
    orders ||--|{ payments : "paid by"
    vendor_orders ||--o| commissions : "earns"
    vendors ||--o{ commissions : "is owed"
    platforms ||--o{ product_prices : lists
    compare_products ||--o{ product_prices : "priced at"

    users { int id PK  text email UK  text password_hash  enum role }
    vendors { int id PK  int user_id FK  text store_name  enum status  int commission_bps }
    products { int id PK  int vendor_id FK  int category_id FK  int price_paise  bool is_active }
    inventory { int product_id PK  int quantity }
    orders { int id PK  int customer_id FK  enum status  int total_paise }
    vendor_orders { int id PK  int order_id FK  int vendor_id FK  enum status  int subtotal_paise }
    order_items { int id PK  int vendor_order_id FK  int product_id FK  int unit_price_paise  int quantity }
    payments { int id PK  int order_id FK  enum method  enum status  int amount_paise }
    commissions { int id PK  int vendor_order_id FK  int rate_bps  int commission_paise  int payout_paise  enum status }
    platforms { int id PK  text slug UK  text name }
    compare_products { int id PK  text slug UK  text brand  text quantity }
    product_prices { int id PK  int compare_product_id FK  int platform_id FK  int price_paise  bool in_stock  timestamp scraped_at }
```

Design decisions:

- **Money is integer paise** everywhere. No floats, no rounding drift.
- **`order_items` snapshot** the product name and unit price, and `product_id` is `ON DELETE SET NULL`, so deleting or repricing a product never changes past orders.
- **`inventory` is its own table** so stock updates do not lock or rewrite product rows.
- **`product_prices` has a unique (product, platform) index**: one current price per platform, replaced on each refresh.

### REST API

All routes return JSON. Errors are `{ "error": "...", "details": [{ "field", "message" }] }` with a proper status code (400 validation, 401 not logged in, 403 wrong role, 404, 409 conflict).

| Method & path | Access | Purpose |
|---|---|---|
| `POST /api/auth/register` · `login` · `logout`, `GET /api/auth/me` | public | Accounts and session |
| `GET /api/compare/products` | public | Search and compare (`q`, `platforms`, `inStock`, `maxPrice`, `category`, `sort`) |
| `GET /api/compare/products/:slug` | public | One product on all platforms |
| `POST /api/compare/basket` | public | Total per platform for a list of items |
| `POST /api/compare/import` | admin | Reload pipeline output |
| `GET /api/products`, `GET /api/products/:id` | public | Storefront (`q`, `category`, `vendor`, `sort`, `page`) |
| `GET /api/categories` | public | Categories |
| `POST /api/categories`, `PATCH`/`DELETE /api/categories/:id` | admin | Manage categories |
| `GET`/`POST /api/orders` | customer | Order history / checkout |
| `GET`/`POST /api/vendor/products`, `PATCH`/`DELETE /api/vendor/products/:id` | approved vendor | Product CRUD, price, stock |
| `GET /api/vendor/orders`, `PATCH /api/vendor/orders/:id` | approved vendor | Orders and status updates |
| `GET /api/admin/vendors`, `PATCH /api/admin/vendors/:id` | admin | Approve / reject vendors |
| `GET /api/admin/products`, `PATCH`/`DELETE /api/admin/products/:id` | admin | Moderate products |
| `GET /api/admin/orders`, `GET /api/admin/stats` | admin | All orders, dashboard numbers |
| `GET`/`POST /api/admin/settlements` | admin | Payout report / mark vendor as paid |
| `GET /api/health` | public | Database check |

### Auth, roles, validation, errors

- **Passwords** are hashed with bcrypt. Login gives the same message for an unknown email and a wrong password.
- **Session** is a signed JWT (HS256, 7 days) in an `httpOnly`, `sameSite=lax` cookie. It carries only the user id; the user and role are re-read from the database on every request.
- **Role checks** live in one place ([`src/server/auth.ts`](src/server/auth.ts)): `requireUser("admin")`, `requireApprovedVendor()`. Vendors are also scoped by `vendor_id` in every query, so one vendor cannot read or edit another's products or orders.
- **Validation** uses Zod schemas ([`validation.ts`](src/server/validation.ts)) for every body and query string.
- **Errors** go through one wrapper ([`errors.ts`](src/server/errors.ts)) that turns known errors into clean JSON and hides unexpected ones behind a generic 500.
- The cart is client-side, but **checkout re-reads every price and stock value from the database**; nothing from the browser is trusted for money.

### Project layout

```
src/app/            pages and API routes (Next.js App Router)
  api/              REST route handlers (thin: auth → validate → call a service)
  compare/          Task 1 UI
  shop/ vendor/ admin/   Task 2 UI
src/server/
  db/               schema, connection, seed data
  services/         business logic (orders, catalog, vendor, admin, compare)
  auth.ts validation.ts errors.ts
pipeline/           Python price pipeline + fixtures + tests
drizzle/            SQL migrations
tests/              integration tests
data/prices.json    pipeline output
```

---

## Task 4: AI tools, GitHub, deployment

**AI coding agent.** This project was built with **Claude Code** (Anthropic's AI coding agent) from the assignment brief. Things the first version got wrong, which were found by testing and then fixed:

- A partial product update (`PATCH` with only `stock`) wiped the description, because the update schema inherited a default value from the create schema. Fixed by giving the update schema no defaults.
- The Zepto fixture has a price sent in rupees instead of paise; the sanity check rejects it and reports it.
- "Coca-Cola Original Taste" did not match "Coca-Cola Soft Drink" until generic words were removed from the title tokens.
- The first pipeline version invented product-page URLs; it now links to each platform's real public search page.

**GitHub.** CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs type-check, lint, tests and a production build for the web app, and the Python tests for the pipeline.

**Environment variables.** Only two: `DATABASE_URL` and `SESSION_SECRET` (see `.env.example`). `SESSION_SECRET` signs the session cookie; if it is not set, the key is derived from `DATABASE_URL` with HMAC-SHA256, so a hosted deploy works with the database variable alone. `.env*` files are git-ignored. No secrets are in the repository; the demo password is test data for seeded accounts only.

**Deployment (Vercel + managed Postgres).**

1. Create a Postgres database (Supabase or Neon) and copy its connection string.
2. Import the repository in Vercel.
3. Set `DATABASE_URL` in the Vercel project settings (the Neon integration adds it for you). `SESSION_SECRET` is optional, see above.
4. Deploy. Migrations and seed data run automatically on first request.

A hosted deployment needs `DATABASE_URL`: serverless instances do not share a local disk, so PGlite is for local development only.

---

## Known limits

- Prices are demo fixtures, not live data (explained above).
- Payments are mocked; there is no real gateway.
- Product photos are freely licensed images from Open Food Facts and Wikimedia Commons (see [PHOTO-CREDITS.md](PHOTO-CREDITS.md)). They were not taken from Blinkit, Zepto or Instamart. A few are a close match rather than the exact pack (for example the bread and the cola bottle size).
- No email verification, password reset or rate limiting on login yet.
- The cart is stored per browser, not per account.
