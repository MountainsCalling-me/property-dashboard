export async function getExistingListing(db, id) {
  return db.prepare("SELECT * FROM listings WHERE id = ?").bind(id).first();
}

export async function insertListing(db, listing) {
  const now = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        `INSERT INTO listings (
          id, source, address, city, state, zip, price, beds, baths, sqft,
          lot_sqft, lot_acres, year_built, property_type, listing_url, image_url,
          description, list_date, api_status, listing_flags, latitude, longitude,
          days_on_market, stage, notes, tour_date, tour_notes,
          first_seen_at, last_seen_at, created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, '', ?, ?,
          ?, 'inbox', '', NULL, '',
          ?, ?, ?, ?
        )`
      )
      .bind(
        listing.id,
        listing.source,
        listing.address,
        listing.city,
        listing.state,
        listing.zip,
        listing.price,
        listing.beds,
        listing.baths,
        listing.sqft,
        listing.lot_sqft,
        listing.lot_acres,
        listing.year_built,
        listing.property_type,
        listing.listing_url,
        listing.image_url,
        listing.description,
        listing.list_date,
        listing.api_status,
        listing.latitude,
        listing.longitude,
        listing.days_on_market,
        now,
        now,
        now,
        now
      ),
    db
      .prepare(
        "INSERT INTO price_history (listing_id, price, recorded_at) VALUES (?, ?, ?)"
      )
      .bind(listing.id, listing.price, now),
    db
      .prepare(
        "INSERT INTO status_history (listing_id, status, recorded_at) VALUES (?, ?, ?)"
      )
      .bind(listing.id, listing.api_status, now),
  ]);
}

export async function updateListing(db, existing, listing) {
  const now = new Date().toISOString();
  const statements = [];
  let priceChanged = false;
  let statusChanged = false;

  let flags = existing.listing_flags || "";

  if (listing.api_status !== existing.api_status) {
    statusChanged = true;
    statements.push(
      db
        .prepare(
          "INSERT INTO status_history (listing_id, status, recorded_at) VALUES (?, ?, ?)"
        )
        .bind(listing.id, listing.api_status, now)
    );

    if (existing.api_status === "Pending" && listing.api_status === "For_Sale") {
      flags = addFlag(flags, "back_on_market");
    } else {
      flags = removeFlag(flags, "back_on_market");
    }
  }

  if (listing.price && listing.price !== existing.price) {
    priceChanged = true;
    statements.push(
      db
        .prepare(
          "INSERT INTO price_history (listing_id, price, recorded_at) VALUES (?, ?, ?)"
        )
        .bind(listing.id, listing.price, now)
    );
  }

  statements.push(
    db
      .prepare(
        `UPDATE listings SET
          price = ?, api_status = ?, days_on_market = ?, listing_flags = ?,
          last_seen_at = ?, updated_at = ?,
          image_url = COALESCE(?, image_url),
          beds = COALESCE(?, beds),
          baths = COALESCE(?, baths),
          sqft = COALESCE(?, sqft),
          lot_sqft = COALESCE(?, lot_sqft),
          lot_acres = COALESCE(?, lot_acres),
          year_built = COALESCE(?, year_built),
          latitude = COALESCE(?, latitude),
          longitude = COALESCE(?, longitude)
        WHERE id = ?`
      )
      .bind(
        listing.price,
        listing.api_status,
        listing.days_on_market,
        flags,
        now,
        now,
        listing.image_url,
        listing.beds,
        listing.baths,
        listing.sqft,
        listing.lot_sqft,
        listing.lot_acres,
        listing.year_built,
        listing.latitude,
        listing.longitude,
        listing.id
      )
  );

  await db.batch(statements);

  return { priceChanged, statusChanged };
}

export async function resurrectListing(db, existing, listing) {
  const now = new Date().toISOString();
  const flags = addFlag(existing.listing_flags || "", "back_on_market");

  await db.batch([
    db
      .prepare(
        "INSERT INTO status_history (listing_id, status, recorded_at) VALUES (?, ?, ?)"
      )
      .bind(listing.id, "resurrected", now),
    db
      .prepare(
        "INSERT INTO status_history (listing_id, status, recorded_at) VALUES (?, ?, ?)"
      )
      .bind(listing.id, listing.api_status, now),
    db
      .prepare(
        `UPDATE listings SET
          api_status = ?, listing_flags = ?, price = ?, days_on_market = ?,
          last_seen_at = ?, updated_at = ?,
          image_url = COALESCE(?, image_url)
        WHERE id = ?`
      )
      .bind(
        listing.api_status,
        flags,
        listing.price,
        listing.days_on_market,
        now,
        now,
        listing.image_url,
        listing.id
      ),
  ]);
}

export async function markGoneListings(db) {
  const lastRun = await db
    .prepare(
      "SELECT ran_at FROM collection_runs WHERE errors IS NULL ORDER BY ran_at DESC LIMIT 1"
    )
    .first();

  if (!lastRun) return 0;

  const hoursSinceLastRun =
    (Date.now() - new Date(lastRun.ran_at).getTime()) / (1000 * 60 * 60);
  if (hoursSinceLastRun > 48) return 0;

  const sevenDaysAgo = new Date(
    Date.now() - 7 * 24 * 60 * 60 * 1000
  ).toISOString();
  const now = new Date().toISOString();

  const stale = await db
    .prepare(
      "SELECT id FROM listings WHERE last_seen_at < ? AND api_status != 'gone'"
    )
    .bind(sevenDaysAgo)
    .all();

  for (const row of stale.results) {
    await db.batch([
      db
        .prepare(
          "INSERT INTO status_history (listing_id, status, recorded_at) VALUES (?, ?, ?)"
        )
        .bind(row.id, "gone", now),
      db
        .prepare(
          "UPDATE listings SET api_status = 'gone', updated_at = ? WHERE id = ?"
        )
        .bind(now, row.id),
    ]);
  }

  return stale.results.length;
}

export async function deleteListing(db, id) {
  await db.batch([
    db.prepare("DELETE FROM price_history WHERE listing_id = ?").bind(id),
    db.prepare("DELETE FROM status_history WHERE listing_id = ?").bind(id),
    db.prepare("DELETE FROM listings WHERE id = ?").bind(id),
  ]);
}

export async function logCollectionRun(db, run) {
  const result = await db
    .prepare(
      `INSERT INTO collection_runs (ran_at, zips_searched, total_results, new_listings, price_changes, status_changes, errors)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      run.ran_at,
      JSON.stringify(run.zips_searched),
      run.total_results,
      run.new_listings,
      run.price_changes,
      run.status_changes,
      run.errors ? JSON.stringify(run.errors) : null
    )
    .run();
  return result.meta.last_row_id;
}

export async function logCollectionRunZips(db, runId, zipLogs) {
  const statements = zipLogs.map((z) =>
    db
      .prepare(
        `INSERT INTO collection_run_zips (run_id, zip, status, results, new_listings, price_changes, status_changes, error, duration_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(runId, z.zip, z.status, z.results, z.new_listings, z.price_changes, z.status_changes, z.error, z.duration_ms)
  );
  await db.batch(statements);
}

export async function getLastRunTime(db) {
  const row = await db
    .prepare(
      "SELECT ran_at FROM collection_runs WHERE errors IS NULL ORDER BY ran_at DESC LIMIT 1"
    )
    .first();
  return row ? new Date(row.ran_at) : null;
}

function addFlag(flags, flag) {
  const set = new Set(flags.split(",").filter(Boolean));
  set.add(flag);
  return [...set].join(",");
}

function removeFlag(flags, flag) {
  const set = new Set(flags.split(",").filter(Boolean));
  set.delete(flag);
  return [...set].join(",");
}
