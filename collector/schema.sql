CREATE TABLE IF NOT EXISTS listings (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL DEFAULT 'zillow',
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
  list_date TEXT,
  api_status TEXT,
  listing_flags TEXT DEFAULT '',
  latitude REAL,
  longitude REAL,
  days_on_market INTEGER,
  stage TEXT DEFAULT 'inbox',
  notes TEXT DEFAULT '',
  tour_date TEXT,
  tour_notes TEXT DEFAULT '',
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS price_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  listing_id TEXT NOT NULL,
  price INTEGER NOT NULL,
  recorded_at TEXT NOT NULL,
  FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS status_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  listing_id TEXT NOT NULL,
  status TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS collection_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ran_at TEXT NOT NULL,
  zips_searched TEXT NOT NULL,
  total_results INTEGER DEFAULT 0,
  new_listings INTEGER DEFAULT 0,
  price_changes INTEGER DEFAULT 0,
  status_changes INTEGER DEFAULT 0,
  errors TEXT
);

CREATE TABLE IF NOT EXISTS collection_run_zips (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id INTEGER NOT NULL,
  zip TEXT NOT NULL,
  status TEXT NOT NULL,
  results INTEGER DEFAULT 0,
  new_listings INTEGER DEFAULT 0,
  price_changes INTEGER DEFAULT 0,
  status_changes INTEGER DEFAULT 0,
  error TEXT,
  duration_ms INTEGER,
  FOREIGN KEY (run_id) REFERENCES collection_runs(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_run_zips_run ON collection_run_zips(run_id);

CREATE INDEX IF NOT EXISTS idx_listings_stage ON listings(stage);
CREATE INDEX IF NOT EXISTS idx_listings_city ON listings(city);
CREATE INDEX IF NOT EXISTS idx_listings_api_status ON listings(api_status);
CREATE INDEX IF NOT EXISTS idx_listings_first_seen ON listings(first_seen_at);
CREATE INDEX IF NOT EXISTS idx_listings_listing_flags ON listings(listing_flags);
CREATE INDEX IF NOT EXISTS idx_price_history_listing ON price_history(listing_id);
CREATE INDEX IF NOT EXISTS idx_status_history_listing ON status_history(listing_id);
