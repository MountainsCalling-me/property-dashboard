import { deleteListing } from "./db.js";

export async function handleRequest(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  if (method === "GET" && path === "/api/listings") {
    return getListings(url, env.DB);
  }

  if (method === "GET" && path === "/api/stats") {
    return getStats(env.DB);
  }

  if (method === "GET" && path === "/api/runs") {
    return getRuns(env.DB);
  }

  if (method === "POST" && path === "/api/listings") {
    return addManualListing(request, env.DB);
  }

  const listingMatch = path.match(/^\/api\/listings\/(.+)$/);
  if (listingMatch) {
    const id = decodeURIComponent(listingMatch[1]);

    if (method === "GET") {
      return getListingDetail(id, env.DB);
    }
    if (method === "PATCH") {
      return updateListingFields(id, request, env.DB);
    }
    if (method === "DELETE") {
      return deleteListingRoute(id, env.DB);
    }
  }

  return Response.json({ error: "Not found" }, { status: 404 });
}

async function getListings(url, db) {
  const stage = url.searchParams.get("stage");
  const city = url.searchParams.get("city");
  const search = url.searchParams.get("search");
  const sort = url.searchParams.get("sort") || "first_seen_at";
  const order = url.searchParams.get("order") || "DESC";

  const allowedSorts = [
    "price",
    "days_on_market",
    "beds",
    "baths",
    "sqft",
    "lot_acres",
    "year_built",
    "first_seen_at",
    "list_date",
    "city",
    "zip",
    "property_type",
    "stage",
  ];
  const safeSort = allowedSorts.includes(sort) ? sort : "first_seen_at";
  const safeOrder = order.toUpperCase() === "ASC" ? "ASC" : "DESC";

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  let query = `SELECT l.*,
    (SELECT ph.price FROM price_history ph
     WHERE ph.listing_id = l.id AND ph.recorded_at > ?
     ORDER BY ph.recorded_at ASC LIMIT 1) as oldest_recent_price
    FROM listings l WHERE 1=1`;
  const params = [sevenDaysAgo];

  if (stage) {
    query += " AND l.stage = ?";
    params.push(stage);
  }
  if (city) {
    query += " AND l.city = ?";
    params.push(city);
  }
  if (search) {
    query += " AND (l.address LIKE ? OR l.city LIKE ?)";
    params.push(`%${search}%`, `%${search}%`);
  }

  query += ` ORDER BY l.${safeSort} ${safeOrder}`;

  const result = await db
    .prepare(query)
    .bind(...params)
    .all();

  return Response.json({ listings: result.results });
}

async function getListingDetail(id, db) {
  const listing = await db
    .prepare("SELECT * FROM listings WHERE id = ?")
    .bind(id)
    .first();

  if (!listing) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  const priceHistory = await db
    .prepare(
      "SELECT * FROM price_history WHERE listing_id = ? ORDER BY recorded_at DESC"
    )
    .bind(id)
    .all();

  const statusHistory = await db
    .prepare(
      "SELECT * FROM status_history WHERE listing_id = ? ORDER BY recorded_at DESC"
    )
    .bind(id)
    .all();

  return Response.json({
    listing,
    priceHistory: priceHistory.results,
    statusHistory: statusHistory.results,
  });
}

async function updateListingFields(id, request, db) {
  const body = await request.json();
  const allowed = ["stage", "notes", "tour_date", "tour_notes"];
  const updates = [];
  const params = [];

  for (const field of allowed) {
    if (field in body) {
      updates.push(`${field} = ?`);
      params.push(body[field]);
    }
  }

  if (updates.length === 0) {
    return Response.json({ error: "No valid fields to update" }, { status: 400 });
  }

  updates.push("updated_at = ?");
  params.push(new Date().toISOString());
  params.push(id);

  await db
    .prepare(`UPDATE listings SET ${updates.join(", ")} WHERE id = ?`)
    .bind(...params)
    .run();

  return Response.json({ ok: true });
}

async function addManualListing(request, db) {
  const body = await request.json();

  if (!body.address || !body.city) {
    return Response.json(
      { error: "address and city are required" },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const id = `manual-${crypto.randomUUID()}`;

  await db
    .prepare(
      `INSERT INTO listings (
        id, source, address, city, state, zip, price, beds, baths, sqft,
        lot_sqft, lot_acres, year_built, property_type, listing_url, image_url,
        description, list_date, api_status, listing_flags, latitude, longitude,
        days_on_market, stage, notes, tour_date, tour_notes,
        first_seen_at, last_seen_at, created_at, updated_at
      ) VALUES (
        ?, 'manual', ?, ?, 'CA', ?, ?, ?, ?, ?,
        NULL, ?, NULL, NULL, ?, NULL,
        NULL, ?, 'manual', '', NULL, NULL,
        NULL, 'inbox', ?, NULL, '',
        ?, ?, ?, ?
      )`
    )
    .bind(
      id,
      body.address,
      body.city,
      body.zip || null,
      body.price || null,
      body.beds || null,
      body.baths || null,
      body.sqft || null,
      body.lot_acres || null,
      body.url || null,
      body.list_date || null,
      body.notes || "",
      now,
      now,
      now,
      now
    )
    .run();

  return Response.json({ id }, { status: 201 });
}

async function deleteListingRoute(id, db) {
  await deleteListing(db, id);
  return Response.json({ ok: true });
}

async function getStats(db) {
  const total = await db
    .prepare("SELECT COUNT(*) as count FROM listings")
    .first();

  const byStage = await db
    .prepare("SELECT stage, COUNT(*) as count FROM listings GROUP BY stage")
    .all();

  const twentyFourHoursAgo = new Date(
    Date.now() - 24 * 60 * 60 * 1000
  ).toISOString();
  const newCount = await db
    .prepare("SELECT COUNT(*) as count FROM listings WHERE first_seen_at > ?")
    .bind(twentyFourHoursAgo)
    .first();

  const sevenDaysAgo = new Date(
    Date.now() - 7 * 24 * 60 * 60 * 1000
  ).toISOString();
  const priceDrops = await db
    .prepare(
      `SELECT COUNT(DISTINCT ph.listing_id) as count
       FROM price_history ph
       JOIN listings l ON ph.listing_id = l.id
       WHERE ph.recorded_at > ?
       AND l.price < (
         SELECT ph2.price FROM price_history ph2
         WHERE ph2.listing_id = l.id AND ph2.recorded_at > ?
         ORDER BY ph2.recorded_at ASC LIMIT 1
       )`
    )
    .bind(sevenDaysAgo, sevenDaysAgo)
    .first();

  return Response.json({
    total: total.count,
    byStage: byStage.results,
    newLast24h: newCount.count,
    priceDrops7d: priceDrops?.count || 0,
  });
}

async function getRuns(db) {
  const runs = await db
    .prepare("SELECT * FROM collection_runs ORDER BY ran_at DESC LIMIT 10")
    .all();

  const runIds = runs.results.map((r) => r.id);
  let zipDetails = [];
  if (runIds.length > 0) {
    const placeholders = runIds.map(() => "?").join(",");
    zipDetails = (
      await db
        .prepare(`SELECT * FROM collection_run_zips WHERE run_id IN (${placeholders}) ORDER BY id`)
        .bind(...runIds)
        .all()
    ).results;
  }

  const zipsByRun = {};
  for (const z of zipDetails) {
    if (!zipsByRun[z.run_id]) zipsByRun[z.run_id] = [];
    zipsByRun[z.run_id].push(z);
  }

  const enriched = runs.results.map((r) => ({
    ...r,
    zipDetails: zipsByRun[r.id] || [],
  }));

  return Response.json({ runs: enriched });
}
