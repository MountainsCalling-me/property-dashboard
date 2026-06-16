# Yosemite Property Tracker — Claude Code Implementation Spec

## What This Is

An automated property search and tracking dashboard for finding a home in the Mariposa County / Yosemite area. Two components:

1. **Collector**: A Cloudflare Worker on a cron schedule that hits RealtyAPI.io's Zillow endpoint to pull listings matching search criteria, stores them in D1, and detects new listings, price changes, and status changes. Also exposes internal API endpoints for the dashboard.
2. **Dashboard**: A Cloudflare Pages site (React) that connects to the collector Worker via service binding. The single source of truth for tracking properties through a review pipeline.

---

## Project Setup

- **GitHub repo**: `yosemite-property-tracker` (already created)
- **Claude Code working directory**: `/yosemite-property-tracker/` (project root)
- **This spec lives at**: `docs/spec.md` within the project
- **Monorepo structure**: `collector/` and `dashboard/` directories in project root

### Assumptions

- Claude Code is launched from within `/yosemite-property-tracker/`
- The git repo is already initialized and connected to GitHub
- All file paths in this spec are relative to the project root
- Wrangler is already authenticated via OAuth (`npx wrangler login` has been run)
- If wrangler is not authenticated, run `npx wrangler login` — this opens a browser for Cloudflare OAuth. No tokens are stored in the project or exposed to Claude Code context

---

## Architecture

```
RealtyAPI.io ──→ Collector Worker (cron 2x/day) ──→ D1 Database
(Zillow endpoint)       ↑                                ↑
                        │ (service binding)              │ (D1 binding)
                        │                                │
                  Dashboard Pages ───────────────────────┘
                  (Pages Functions call Collector via service binding)
```

### Service Binding Model

The dashboard Pages Functions use a **service binding** to call the collector Worker internally. This means:

- The collector Worker owns the D1 binding AND the RealtyAPI secret
- The collector Worker exposes internal API routes (GET /api/listings, PATCH /api/listings/:id, etc.)
- The dashboard Pages Functions proxy requests to the collector Worker via service binding — no public API URL needed
- The dashboard static assets (React) call Pages Functions at `/api/*`, which internally call the collector Worker
- **The RealtyAPI key never leaves the collector Worker context**

```
Browser → Pages (React) → Pages Functions → [service binding] → Collector Worker → D1
```

### Bindings Summary

**Collector Worker (`wrangler.toml`)**:
- D1 binding: `DB` → `yosemite-properties`
- Secret: `REALTY_API_KEY` (via 1Password, see below)

**Dashboard Pages (`wrangler.toml`)**:
- Service binding: `COLLECTOR` → `yosemite-property-collector`
- D1 binding: `DB` → `yosemite-properties` (direct read access for dashboard queries — avoids unnecessary round-trips through service binding for simple reads)

---

## Secrets Management

### RealtyAPI Key

Store the RealtyAPI key in your preferred secrets manager (1Password, Doppler, etc.).

**CRITICAL: Do NOT expose the API key in terminal output or Claude Code context.**

To set the Wrangler secret, pipe directly from your secrets manager. Run from project root:

```bash
# Example with 1Password CLI:
cd collector && op read "op://your-vault/realty-api-key/api_key" | npx wrangler secret put REALTY_API_KEY && cd ..
# Or pipe it directly:
echo "YOUR_KEY" | cd collector && npx wrangler secret put REALTY_API_KEY && cd ..
```

This command:
- Pipes the key directly into `wrangler secret put` via stdin
- The key never appears in terminal output, shell history, or Claude Code context
- Never use `export`, `--value`, or any flag that would print the key

**Never put the API key in**:
- `wrangler.toml` `[vars]` section
- `.env` files committed to git
- Any `console.log` or debug output in the Worker code
- Any Claude Code prompt or response

### Wrangler Authentication

Use OAuth for all wrangler/Cloudflare operations. Run from project root:

```bash
npx wrangler login
# Opens browser for Cloudflare OAuth flow
# Token stored locally by wrangler (~/.wrangler), not in project files
```

### Auth for Dashboard Access

Configure **Cloudflare Zero Trust** to lock down the dashboard after deployment. The spec does not need to implement auth — Zero Trust handles it at the network layer. The dashboard should be built assuming the user is authenticated (no login screen, no session management).

---

## Search Criteria (Configurable)

All search parameters must be defined as variables in a single config file so they can be changed without touching logic. Adding or removing an area is a one-line edit + `wrangler deploy`.

**Important**: Three of the five target areas share zip code 95338. The collector must deduplicate by zip before making API calls to avoid wasting requests.

```js
// collector/src/config.js — SINGLE SOURCE OF TRUTH for search params
export const SEARCH_CONFIG = {
  // Areas to search — add/remove as needed.
  // These are the LOGICAL areas for display/labeling purposes.
  areas: [
    { name: "Midpines", state: "CA", zip: "95345" },
    { name: "Mariposa", state: "CA", zip: "95338" },  // shares zip with Bootjack, Mt Bullion
    { name: "El Portal", state: "CA", zip: "95318" },
    { name: "Bootjack", state: "CA", zip: "95338" },  // shares zip with Mariposa
    { name: "Mount Bullion", state: "CA", zip: "95338" },  // shares zip with Mariposa
  ],

  // Unique zips derived from areas — THIS is what gets queried.
  // Collector must deduplicate areas by zip before making API calls.
  // With current areas: 3 unique zips = 3 API calls per run.
  //   95345 → Midpines
  //   95338 → Mariposa, Bootjack, Mount Bullion
  //   95318 → El Portal
  //
  // NOTE: The initial config covers the Hwy 140 corridor well but does not
  // include all of Mariposa County. Notable omissions:
  //   95306 → Catheys Valley (southern Mariposa County, reasonable properties)
  //   95389 → Yosemite West (rare but high-value listings)
  // These can be added later with a one-line edit.

  // API-level filters — keep these LOOSE. Mariposa County volume is tiny
  // (30-60 active listings total). Pull everything under the price ceiling
  // and let the dashboard handle triage via sort and pipeline stages.
  maxPrice: 700000,

  // Property types to include
  propertyTypes: ["SingleFamily", "MultiFamily", "Land"],

  // NOT filtered at API level (intentionally):
  // beds, baths, sqft, lot size — all come through unfiltered.
  // Reason: a vacant Land listing has 0 beds and would be excluded.
  // A 1-bed cabin with a bonus room might work. Cast the wide net here,
  // apply human judgment in the dashboard.

  // Listing status filter (verify exact enum values from RealtyAPI docs)
  listingStatus: "For_Sale",
};
```

**Request budget (corrected)**:
- 3 unique zips x 1 search request = 3 requests per run
- 2 runs/day x 30 days = 180 requests/month
- Free tier = 250/month — **comfortably within free tier at 2x/day**

---

## RealtyAPI Integration — CRITICAL: Read Their Docs First

### v1 Scope: Zillow-only

For v1, the collector uses **only the Zillow endpoint** on RealtyAPI. This avoids cross-source deduplication complexity (Zillow zpids and Redfin IDs are completely different identifier systems). All listings use `zpid` (Zillow Property ID) as the primary key.

Cross-source integration (Redfin, Realtor) is deferred to a future version.

### API Details — VERIFY ALL OF THESE FROM OFFICIAL DOCS

The following is based on RealtyAPI's documentation and pressure testing as of April 2026. **The exact endpoint paths, parameter names, and response field names MUST be verified from the official RealtyAPI documentation before writing any collector code.**

What has been confirmed:

```
# Auth header (CONFIRMED — not Bearer auth):
x-realtyapi-key: YOUR_API_KEY

# Base URL pattern (CONFIRMED):
https://[platform].realtyapi.io/
# For Zillow: https://zillow.realtyapi.io/

# Search endpoint (path needs verification from docs):
GET https://zillow.realtyapi.io/search?location={zip_or_city}
```

**What we know is WRONG and must not be used**:
- ~~`Authorization: Bearer` header~~ — RealtyAPI uses `x-realtyapi-key` header
- ~~`zillow.realtyapi.com`~~ — NXDOMAIN. Correct: `zillow.realtyapi.io`
- ~~`api.realtyapi.io`~~ — NXDOMAIN. Correct: `zillow.realtyapi.io` for Zillow endpoints
- ~~`min_price` / `max_price` params~~ — Parameter names need verification from docs
- ~~`for_sale` lowercase~~ — Status enums are likely PascalCase (e.g., `For_Sale`)
- ~~`ready_to_build` status~~ — This is a Realtor.com concept, not in Zillow/RealtyAPI
- ~~Images in search results~~ — Images likely require a separate detail/images endpoint

### Field Mapping

The collector must normalize the API response fields to our D1 schema. The exact field names in the API response are **unknown until the pre-build validation step** is completed.

```js
// collector/src/field-map.js
//
// ██████  PLACEHOLDER — REWRITE AFTER PRE-BUILD VALIDATION  ██████
//
// This function WILL need a complete rewrite once we see an actual API response.
// The field names below are guesses based on typical Zillow data patterns.
// Save a real response to docs/sample-api-response.json and rewrite this mapping.
//
export function normalizeZillowListing(raw) {
  // TODO: Map actual API response fields to our D1 schema.
  // Expected output shape:
  // {
  //   id: String(raw.zpid),         // Zillow Property ID — our PK
  //   source: "zillow",
  //   address: "...",
  //   city: "...",
  //   state: "CA",
  //   zip: "...",
  //   price: number|null,
  //   beds: number|null,
  //   baths: number|null,
  //   sqft: number|null,
  //   lot_sqft: number|null,
  //   lot_acres: number|null,       // convert from sqft if API returns sqft
  //   year_built: number|null,
  //   property_type: string|null,
  //   listing_url: string|null,
  //   image_url: null,              // defer images for v1
  //   description: string|null,
  //   list_date: string|null,       // ISO date
  //   api_status: string|null,      // raw status from API
  //   latitude: number|null,
  //   longitude: number|null,
  //   days_on_market: number|null,
  // }
  throw new Error("normalizeZillowListing: PLACEHOLDER — implement after seeing real API response");
}
```

### Pre-Build Validation (MANDATORY)

**Before writing any collector code**, validate:
1. API coverage for Mariposa County zip codes
2. Exact search endpoint path and parameters
3. Exact response field names and structure
4. Confirm auth header works

Run from project root — pipe the API key so it never appears in terminal:

```bash
# Step 1: Test search by zip code (set $REALTY_API_KEY in your env, or pipe from a secrets manager)
curl -s -H "x-realtyapi-key: $REALTY_API_KEY" "https://zillow.realtyapi.io/search?location=95345" | python3 -m json.tool | head -80

# Step 2: If Step 1 returns results, save a full response for field mapping
curl -s -H "x-realtyapi-key: $REALTY_API_KEY" "https://zillow.realtyapi.io/search?location=95345" > docs/sample-api-response.json

# Step 3: Test the other unique zip codes
# 95338 (Mariposa/Bootjack/Mt Bullion)
curl -s -H "x-realtyapi-key: $REALTY_API_KEY" "https://zillow.realtyapi.io/search?location=95338" | python3 -m json.tool | head -80

# 95318 (El Portal)
curl -s -H "x-realtyapi-key: $REALTY_API_KEY" "https://zillow.realtyapi.io/search?location=95318" | python3 -m json.tool | head -80
```

**If results are thin or empty**:
- Try "Mariposa County, CA" as a single broad location string
- Try city name instead of zip: `location=Midpines, CA`
- Check if a different endpoint supports county-level search
- If no coverage at all, evaluate alternative APIs before building

**After validation**: Save the full API response to `docs/sample-api-response.json`. This becomes the reference for rewriting `field-map.js` and building test fixtures.

**Do not proceed with collector implementation until API coverage and field mapping are confirmed.**

---

## D1 Database Schema

File: `collector/schema.sql`

**Notes on design decisions**:
- D1 enforces foreign keys by default — no PRAGMA needed
- ON DELETE CASCADE ensures child rows are cleaned up automatically
- `is_new` column removed — computed from `first_seen_at` everywhere (single source of truth)
- `api_status` stores raw API status; `listing_flags` stores synthetic flags like "back_on_market" that the collector computes
- All timestamps stored as ISO 8601 UTC with Z suffix

```sql
-- Listings: every unique property we've ever seen
CREATE TABLE IF NOT EXISTS listings (
  id TEXT PRIMARY KEY,                    -- Zillow zpid (as string)
  source TEXT NOT NULL DEFAULT 'zillow',  -- "zillow" or "manual" for v1
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT DEFAULT 'CA',
  zip TEXT,
  price INTEGER,
  beds INTEGER,
  baths REAL,
  sqft INTEGER,
  lot_sqft INTEGER,
  lot_acres REAL,
  year_built INTEGER,
  property_type TEXT,
  listing_url TEXT,
  image_url TEXT,
  description TEXT,
  list_date TEXT,                         -- ISO date string
  api_status TEXT,                        -- Raw status from API: "For_Sale", "Pending", etc.
                                          -- Always overwritten by collector to match API
  listing_flags TEXT DEFAULT '',          -- Comma-separated synthetic flags: "back_on_market"
                                          -- Set by collector based on status_history analysis
                                          -- Cleared when no longer applicable
  latitude REAL,
  longitude REAL,
  days_on_market INTEGER,

  -- Tracker fields (user-managed via dashboard — COLLECTOR NEVER OVERWRITES THESE)
  stage TEXT DEFAULT 'inbox',             -- inbox, l1, l2, toured, consider, pass
  notes TEXT DEFAULT '',
  tour_date TEXT,
  tour_notes TEXT DEFAULT '',

  -- System fields
  first_seen_at TEXT NOT NULL,            -- ISO timestamp UTC — when collector first found it
  last_seen_at TEXT NOT NULL,             -- ISO timestamp UTC — last time collector confirmed it
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Price history: track every price change
CREATE TABLE IF NOT EXISTS price_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  listing_id TEXT NOT NULL,
  price INTEGER NOT NULL,
  recorded_at TEXT NOT NULL,              -- ISO timestamp UTC
  FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE
);

-- Status history: track status changes (For_Sale → Pending → For_Sale again)
CREATE TABLE IF NOT EXISTS status_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  listing_id TEXT NOT NULL,
  status TEXT NOT NULL,
  recorded_at TEXT NOT NULL,              -- ISO timestamp UTC
  FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE
);

-- Collection runs: log each cron execution
CREATE TABLE IF NOT EXISTS collection_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ran_at TEXT NOT NULL,
  zips_searched TEXT NOT NULL,            -- JSON array of zip codes searched
  total_results INTEGER DEFAULT 0,
  new_listings INTEGER DEFAULT 0,
  price_changes INTEGER DEFAULT 0,
  status_changes INTEGER DEFAULT 0,
  errors TEXT                             -- JSON array of error messages, null if clean
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_listings_stage ON listings(stage);
CREATE INDEX IF NOT EXISTS idx_listings_city ON listings(city);
CREATE INDEX IF NOT EXISTS idx_listings_api_status ON listings(api_status);
CREATE INDEX IF NOT EXISTS idx_listings_first_seen ON listings(first_seen_at);
CREATE INDEX IF NOT EXISTS idx_listings_listing_flags ON listings(listing_flags);
CREATE INDEX IF NOT EXISTS idx_price_history_listing ON price_history(listing_id);
CREATE INDEX IF NOT EXISTS idx_status_history_listing ON status_history(listing_id);
```

### Deleting Listings

Use `db.batch()` for atomic deletes as belt-and-suspenders alongside CASCADE:

```js
async function deleteListing(db, id) {
  await db.batch([
    db.prepare("DELETE FROM price_history WHERE listing_id = ?").bind(id),
    db.prepare("DELETE FROM status_history WHERE listing_id = ?").bind(id),
    db.prepare("DELETE FROM listings WHERE id = ?").bind(id),
  ]);
}
```

---

## Component 1: Collector Worker

### Project: `collector/`

**collector/wrangler.toml:**
```toml
name = "yosemite-property-collector"
main = "src/index.js"
compatibility_date = "2024-12-01"

[triggers]
crons = ["0 14,2 * * *"]  # 7am and 7pm Pacific during PDT (6am/6pm during PST — acceptable drift)

[[d1_databases]]
binding = "DB"
database_name = "yosemite-properties"
database_id = "<FILL_AFTER_D1_CREATION>"

# REALTY_API_KEY is a secret — set via:
# echo "YOUR_KEY" | npx wrangler secret put REALTY_API_KEY
```

### Worker Routes

The collector Worker serves dual purpose: cron-triggered collection AND internal API for the dashboard.

```
# Cron trigger — runs automatically
scheduled() → runs collection logic

# Internal API routes (called by dashboard via service binding)
GET    /api/listings          → list all, with query params (stage, city, sort, order, search)
GET    /api/listings/:id      → single listing + price_history + status_history
PATCH  /api/listings/:id      → update user fields (stage, notes, tour_date, tour_notes)
POST   /api/listings          → manually add a listing
DELETE /api/listings/:id      → delete listing + cascade children
GET    /api/stats             → summary counts (total, by_stage, new_24h, price_drops_7d)
GET    /api/runs              → last 10 collection run logs

# Dev/debug route (see rate limiting note below)
GET    /test-run              → triggers collection logic on-demand (not just via cron)
```

### /test-run Rate Limiting

The `/test-run` route triggers a full collection run and burns API requests. If accidentally hit repeatedly (or if the dashboard is briefly public before Zero Trust is configured), it could exhaust the 250/month free tier.

**Safeguard**: Before running collection, check the `collection_runs` table. If a successful run completed within the last 30 minutes, return early with a message like `"Skipped — last run was X minutes ago"`. This prevents accidental budget burn while still allowing intentional test runs.

### Collector Logic (pseudocode):

```
On cron trigger (or /test-run after rate limit check):
  1. Read SEARCH_CONFIG.areas, deduplicate by zip code → unique_zips
  2. For each unique zip:
     a. Call RealtyAPI Zillow search endpoint with zip + filters
        URL: https://zillow.realtyapi.io/search?location={zip}
        Header: x-realtyapi-key: {env.REALTY_API_KEY}
     b. Parse results, normalize via field-map.js into listing objects
     c. If API errors for this zip, log error and continue to next zip
  3. For each normalized listing:
     a. Look up listing by zpid (id) in D1
     b. IF NEW (not in D1):
        - Insert into listings with stage = 'inbox'
        - Insert initial price into price_history
        - Insert initial status into status_history
        - Increment new_listings counter
     c. IF EXISTS:
        - Update last_seen_at, updated_at
        - If price changed: insert into price_history, increment price_changes counter
        - If api_status changed:
            * Insert into status_history
            * Increment status_changes counter
            * If previous api_status was "Pending" and new is "For_Sale":
                set listing_flags = "back_on_market"
            * Otherwise: clear "back_on_market" from listing_flags
        - Update api_status, price, days_on_market (always mirror API)
        - Do NOT overwrite: stage, notes, tour_date, tour_notes
  4. Handle "gone" listings (with cron-failure safety):
     - First, check collection_runs for the most recent SUCCESSFUL run.
     - Only mark listings as "gone" if the most recent successful run was within
       the last 48 hours. This prevents mass-marking everything as "gone" after
       a multi-day cron failure or API outage.
     - If safe to proceed: any listing with last_seen_at > 7 days ago AND
       api_status != 'gone': set api_status = 'gone', insert status_history entry
     - If a "gone" listing reappears in API results:
       set api_status to whatever the API reports, insert status_history entry
       with status = "resurrected", set listing_flags = "back_on_market"
       Stage is NOT reset — stays wherever the user put it.
  5. Insert collection_runs log entry with counts and any errors
```

### Key Logic: `back_on_market` Flag

- `api_status` — always mirrors the raw API status. Overwritten every run. ("For_Sale", "Pending", "Sold", "gone")
- `listing_flags` — synthetic, computed by the collector based on history analysis. Stored as comma-separated string.

The collector sets `listing_flags = "back_on_market"` when it detects a Pending→For_Sale transition via status_history. The dashboard reads `listing_flags` for badge display. The flag persists until the user moves the listing out of Inbox (or a configurable time window — 7 days is reasonable).

### RealtyAPI Client

```js
// collector/src/api-client.js
export async function searchByZip(zip, apiKey) {
  // Auth: x-realtyapi-key header (NOT Bearer)
  // Base: https://zillow.realtyapi.io/ (NOT .com, NOT api.realtyapi.io)
  const url = new URL("https://zillow.realtyapi.io/search");
  url.searchParams.set("location", zip);
  // Add additional filter params here once verified from docs

  const response = await fetch(url.toString(), {
    headers: { "x-realtyapi-key": apiKey },
  });

  if (!response.ok) {
    throw new Error(`RealtyAPI error ${response.status}: ${await response.text()}`);
  }

  return response.json();
}
```

---

## Component 2: Dashboard

### Project: `dashboard/`

React app (Vite + React) deployed to Cloudflare Pages. Pages Functions proxy API calls to the collector Worker via service binding.

**dashboard/wrangler.toml:**
```toml
name = "yosemite-property-dashboard"
compatibility_date = "2024-12-01"
pages_build_output_dir = "./dist"

# Service binding to collector Worker (for write operations + triggering runs)
[[services]]
binding = "COLLECTOR"
service = "yosemite-property-collector"

# Direct D1 binding (for read queries — avoids round-trip through service binding)
[[d1_databases]]
binding = "DB"
database_name = "yosemite-properties"
database_id = "<SAME_ID_AS_COLLECTOR>"
```

### Pages Functions

All routes under `dashboard/functions/api/`:

**Pattern**: For read-only operations (listing queries, stats), Pages Functions query D1 directly via the DB binding. For write operations (update stage, add listing, trigger collection), Pages Functions call the collector Worker via the COLLECTOR service binding.

```
dashboard/functions/api/
├── listings.js              # GET: query DB directly. POST: call COLLECTOR
├── listings/
│   └── [id].js              # GET: query DB directly. PATCH/DELETE: call COLLECTOR
├── stats.js                 # GET: query DB directly
└── runs.js                  # GET: query DB directly
```

Example Pages Function using service binding:

```js
// dashboard/functions/api/listings/[id].js

export async function onRequestPatch(context) {
  const { params, request, env } = context;
  const body = await request.json();

  // Forward write to collector Worker via service binding.
  // NOTE: The hostname "internal.local" is arbitrary — service bindings ignore it.
  // Only the path matters for routing inside the Worker.
  const response = await env.COLLECTOR.fetch(
    new Request(`https://internal.local/api/listings/${params.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
  );

  return response;
}

export async function onRequestGet(context) {
  const { params, env } = context;

  const listing = await env.DB.prepare(
    "SELECT * FROM listings WHERE id = ?"
  ).bind(params.id).first();

  const priceHistory = await env.DB.prepare(
    "SELECT * FROM price_history WHERE listing_id = ? ORDER BY recorded_at DESC"
  ).bind(params.id).all();

  const statusHistory = await env.DB.prepare(
    "SELECT * FROM status_history WHERE listing_id = ? ORDER BY recorded_at DESC"
  ).bind(params.id).all();

  return Response.json({
    listing,
    priceHistory: priceHistory.results,
    statusHistory: statusHistory.results,
  });
}
```

Example read-only Pages Function:

```js
// dashboard/functions/api/stats.js

export async function onRequestGet(context) {
  const { env } = context;

  const total = await env.DB.prepare("SELECT COUNT(*) as count FROM listings").first();

  const byStage = await env.DB.prepare(
    "SELECT stage, COUNT(*) as count FROM listings GROUP BY stage"
  ).all();

  // New in last 24h — computed from first_seen_at, no is_new column
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const newCount = await env.DB.prepare(
    "SELECT COUNT(*) as count FROM listings WHERE first_seen_at > ?"
  ).bind(twentyFourHoursAgo).first();

  return Response.json({
    total: total.count,
    byStage: byStage.results,
    newLast24h: newCount.count,
  });
}
```

### Dashboard UI Specification

Design direction: clean, utilitarian, fast. CRM for house hunting. Not flashy.

**Fonts** (load from Google Fonts):
- Headings: DM Sans 600/700
- Body: DM Sans 400/500
- Data/prices: JetBrains Mono 400/500

**Color variables** (CSS custom properties in `dashboard/src/styles/index.css`):
```css
:root {
  --bg-primary: #fafafa;
  --bg-card: #ffffff;
  --text-primary: #1a1a1a;
  --text-secondary: #666666;
  --text-muted: #999999;
  --border: #e2e5ea;
  --accent: #2563eb;

  /* Stage colors */
  --stage-inbox: #E8B931;
  --stage-l1: #5B9BD5;
  --stage-l2: #7C68AE;
  --stage-toured: #2E8B57;
  --stage-consider: #D4622B;
  --stage-pass: #8B8B8B;

  /* DOM urgency colors */
  --dom-hot: #c0392b;        /* 0-7 days: ACT NOW */
  --dom-warm: #f0c040;       /* 8-21 days: normal */
  --dom-stale: #e67e22;      /* 22-45 days: aging */
  --dom-negotiate: #27ae60;  /* 45+ days: NEGOTIATE */

  /* Alert badge colors */
  --badge-new: #c0392b;
  --badge-price-drop: #8b5cf6;
  --badge-back-on-market: #059669;
}
```

**DOM Badge Logic** (in `dashboard/src/config.js`):
```js
export const DOM_THRESHOLDS = {
  hot: 7,       // 0-7 days → red "X days — ACT NOW"
  warm: 21,     // 8-21 days → yellow "X days"
  stale: 45,    // 22-45 days → orange "X days — aging"
  // 45+ days → green "X days — NEGOTIATE"
};

export const STAGES = [
  { key: "inbox", label: "Inbox", color: "var(--stage-inbox)", desc: "New — needs first look" },
  { key: "l1", label: "L1 Reviewed", color: "var(--stage-l1)", desc: "Reviewed one-liner data" },
  { key: "l2", label: "L2 Reviewed", color: "var(--stage-l2)", desc: "Photos, map, details reviewed" },
  { key: "toured", label: "Toured", color: "var(--stage-toured)", desc: "Physically visited" },
  { key: "consider", label: "Consider", color: "var(--stage-consider)", desc: "Active contender" },
  { key: "pass", label: "Pass", color: "var(--stage-pass)", desc: "Crossed off" },
];
```

**"New" detection** — computed from `first_seen_at`, no database column:
```js
export function isNewListing(firstSeenAt) {
  const hoursSinceFirstSeen = (Date.now() - new Date(firstSeenAt).getTime()) / (1000 * 60 * 60);
  return hoursSinceFirstSeen <= 24;
}
```

**Price drop detection** — sorts internally to avoid caller sort-order bugs:
```js
// "Current price is lower than the oldest price recorded in the last 7 days"
export function hasPriceDrop(currentPrice, priceHistory) {
  const sevenDaysAgo = Date.now() - (7 * 24 * 60 * 60 * 1000);
  const recentHistory = priceHistory
    .filter(p => new Date(p.recorded_at).getTime() >= sevenDaysAgo)
    .sort((a, b) => new Date(a.recorded_at) - new Date(b.recorded_at)); // oldest first
  if (recentHistory.length === 0) return null;
  const oldestRecentPrice = recentHistory[0].price; // oldest entry after sorting asc
  if (currentPrice < oldestRecentPrice) {
    return { dropped: true, delta: oldestRecentPrice - currentPrice };
  }
  return null;
}
```

### Dashboard Views

#### 1. Pipeline View (default)
- 6 columns: Inbox → L1 Reviewed → L2 Reviewed → Toured → Consider → Pass
- Each card shows: address, city, price (monospace), DOM badge (color-coded), bed/bath/sqft one-liner
- **Badges on cards**:
  - Red "NEW" badge: `first_seen_at` within last 24 hours (computed client-side)
  - Purple "PRICE DROP -$X" badge: price drop detected in last 7 days (computed from price_history)
  - Green "BACK ON MARKET" badge: `listing_flags` contains "back_on_market"
- Click card → opens detail panel

#### 2. Table View
- Sortable columns: Zip, City, Price, DOM, Beds, Baths, Sqft, Lot Acres, Year Built, Property Type, Stage, List Date
- Same badges inline
- Click row → opens detail panel

#### 3. Detail Panel (right-side panel or modal)
- Full address + city
- Price with price history (sparkline or list of historical prices with dates)
- All property attributes: beds, baths, sqft, lot acres, year built, property type
- DOM with urgency badge
- Listing URL → opens in new tab
- Thumbnail image if available (v1: may be empty)
- **Stage selector**: buttons to move between stages
- **Notes**: textarea for general notes
- **Tour date**: date picker
- **Tour notes**: separate textarea ("What did you see? Would you offer? Why pass?")
- **Status history timeline**: reverse-chron list of status changes
- **Delete button**: with confirmation

#### 4. Top Bar / Summary Strip (always visible)
- Total properties count
- Count per stage (as filter chips — click to filter)
- "X new in last 24h" — bold/highlighted if > 0
- "X price drops in last 7d" — bold/highlighted if > 0
- Search box (filters by address/city text match)
- Sort dropdown (List Date, DOM, Price, Beds, Baths, Sqft, Lot Acres, Year Built, Property Type, Stage, Zip, City)
- Sort direction toggle
- "Add manually" button

#### 5. Activity Feed (v1 nice-to-have)
Collapsible section at top or separate tab. Reverse-chronological:
- "NEW: 123 Yosemite Dr, Midpines — $450,000 — 3bd/2ba"
- "PRICE DROP: 456 Oak Rd, Mariposa — $525,000 → $499,000"
- "BACK ON MARKET: 789 Pine Ln, El Portal"

Built from price_history + status_history + listings.first_seen_at.

### Manual Add Flow

User can manually add a property (FSBO, Craigslist, word of mouth). Form fields:
- Address (required)
- City (required)
- Price, Beds, Baths, Sqft, Lot acres
- List date
- URL
- Notes

Inserted with `source = "manual"`, `stage = "inbox"`, `first_seen_at = now`, `id = "manual-" + crypto.randomUUID()`.

### Mobile Responsiveness

Mobile responsiveness is required. Requirements:
- Pipeline view: horizontal scroll on mobile, each column min-width ~180px
- Table view: horizontal scroll with sticky first column (address)
- Detail panel: full-screen overlay on mobile (< 768px)
- Top bar: collapsible filters, search always visible
- Touch targets: minimum 44px height for buttons

---

## File Structure

```
yosemite-property-tracker/          ← Claude Code launches here (project root)
├── .gitignore
├── README.md
│
├── docs/
│   ├── spec.md                       # THIS FILE — implementation spec
│   └── sample-api-response.json      # Saved during pre-build validation
│
├── collector/
│   ├── wrangler.toml
│   ├── package.json
│   ├── schema.sql
│   └── src/
│       ├── index.js              # Worker entry: scheduled() + fetch() router
│       ├── config.js             # Search criteria (areas, filters, zips)
│       ├── api-client.js         # RealtyAPI fetch wrapper (x-realtyapi-key header)
│       ├── field-map.js          # PLACEHOLDER — normalize API response → D1 schema
│       ├── collector.js          # Core collection + diff logic
│       ├── db.js                 # D1 query helpers (read + write)
│       └── routes.js             # Internal API route handlers
│
├── dashboard/
│   ├── wrangler.toml
│   ├── package.json
│   ├── vite.config.js
│   ├── index.html
│   ├── functions/
│   │   └── api/
│   │       ├── listings.js       # GET (DB direct), POST (→ COLLECTOR)
│   │       ├── listings/
│   │       │   └── [id].js       # GET (DB direct), PATCH/DELETE (→ COLLECTOR)
│   │       ├── stats.js          # GET (DB direct)
│   │       └── runs.js           # GET (DB direct)
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       ├── config.js             # UI config: stages, DOM thresholds, colors, badge logic
│       ├── api.js                # Fetch wrapper for /api/* calls
│       ├── components/
│       │   ├── TopBar.jsx        # Summary strip + filters + search + add button
│       │   ├── PipelineView.jsx  # Kanban columns by stage
│       │   ├── TableView.jsx     # Sortable table
│       │   ├── DetailPanel.jsx   # Property detail + notes + tour + history
│       │   ├── PropertyCard.jsx  # Single card in pipeline view
│       │   ├── AddForm.jsx       # Manual add form
│       │   ├── Badges.jsx        # NEW, PRICE DROP, BACK ON MARKET badge components
│       │   └── PriceHistory.jsx  # Price change sparkline or timeline
│       └── styles/
│           └── index.css         # CSS variables + base styles + responsive breakpoints
│
└── .github/
    └── (future: actions for deploy if desired)
```

### .gitignore

```
node_modules/
dist/
.wrangler/
.dev.vars
*.log
```

---

## Deployment Steps

```bash
# All commands run from project root: /yosemite-property-tracker/

# 1. Create D1 database
npx wrangler d1 create yosemite-properties
# Note the database_id from output → put in BOTH collector/wrangler.toml and dashboard/wrangler.toml

# 2. Run schema migration (use --remote to apply to production D1)
npx wrangler d1 execute yosemite-properties --file=collector/schema.sql --remote

# 3. Set RealtyAPI key (pipe from your secrets manager so key never appears in shell history)
cd collector && echo "YOUR_KEY" | npx wrangler secret put REALTY_API_KEY && cd ..

# 4. Deploy collector Worker
cd collector && npx wrangler deploy && cd ..

# 5. Deploy dashboard
cd dashboard && npm install && npm run build && npx wrangler pages deploy dist --project-name=yosemite-property-dashboard && cd ..

# 6. Verify cron is working
# NOTE: `wrangler triggers list` does not exist.
# Crons are confirmed in the output of `wrangler deploy` (step 4).
# Can also verify in Cloudflare dashboard: Workers & Pages → yosemite-property-collector → Triggers tab.

# 7. Test collector manually
curl https://yosemite-property-collector.<subdomain>.workers.dev/test-run

# 8. Lock down dashboard with Cloudflare Zero Trust (manual step, not in this spec)
# Dashboard URL: <your-project>.pages.dev
```

---

## Key Implementation Rules

1. **Never overwrite user data during collection.** The collector updates price, api_status, days_on_market, last_seen_at, listing_flags. It NEVER touches stage, notes, tour_date, or tour_notes. Those are sacred user fields.

2. **v1 is Zillow-only.** All listings use `zpid` as the primary key. No cross-source deduplication. Cross-source (Redfin, Realtor) is a future enhancement.

3. **"New" is computed, not stored.** Determine "new" from `first_seen_at` everywhere (client-side and server-side). No `is_new` column.

4. **Price drop detection.** Dashboard computes: "current price < oldest price recorded in last 7 days." The `hasPriceDrop` function sorts internally — callers do not need to pre-sort.

5. **`api_status` vs `listing_flags`.** `api_status` always mirrors raw API data (overwritten every run). `listing_flags` stores computed states like "back_on_market" that persist across runs.

6. **Gone + resurrection.** Listings not seen for 7+ days get `api_status = 'gone'` — BUT only if the most recent successful collection run was within the last 48 hours (prevents mass-marking after cron failures). If they reappear, `api_status` resets to API value, `listing_flags` gets "back_on_market", status_history logs "resurrected". Stage is NOT reset.

7. **Zip deduplication.** Collector deduplicates areas by zip before making API calls. 5 areas = 3 unique zips = 3 API calls per run.

8. **Mobile-first.** Responsive is not optional.

9. **No API key exposure.** The RealtyAPI key lives only in the collector Worker's secret store. It is never logged, never printed, never passed as a CLI argument, never appears in Claude Code context.

10. **Test route rate limiting.** `/test-run` checks `collection_runs` for a successful run in the last 30 minutes. If one exists, return early without burning API requests.

11. **Error resilience.** If RealtyAPI errors for one zip, log and continue. One failed zip must not kill the run. All errors logged in collection_runs table.

12. **Service binding URL convention.** When calling the collector via service binding, use `https://internal.local/api/...` as the URL. The hostname is arbitrary (service bindings ignore it) — only the path is used for routing.

13. **All timestamps UTC.** Store all timestamps as ISO 8601 with Z suffix. Never local time.

14. **RealtyAPI auth.** Header: `x-realtyapi-key: {key}`. Base URL: `https://zillow.realtyapi.io/`. NOT Bearer auth, NOT `.com`.

---

## Future Enhancements (NOT for v1)

- Cross-source integration (Redfin, Realtor.com) with dedup by address matching
- Additional zip codes: 95306 (Catheys Valley), 95389 (Yosemite West)
- Email/push digest of new/changed listings
- Settings page in dashboard for managing areas and filters (currently: edit config.js + redeploy)
- Map view showing all tracked properties
- Property images via separate RealtyAPI detail endpoint
- Comparable sales data for "Consider" stage properties
- Mortgage calculator integration
- Export to Google Sheets
- GitHub Actions for CI/CD deploys
