export async function onRequestGet(context) {
  try {
    const { request, env } = context;
    const url = new URL(request.url);

    const stage = url.searchParams.get("stage");
    const city = url.searchParams.get("city");
    const search = url.searchParams.get("search");
    const sort = url.searchParams.get("sort") || "first_seen_at";
    const order = url.searchParams.get("order") || "DESC";

    const allowedSorts = [
      "price", "days_on_market", "beds", "baths", "sqft", "lot_acres",
      "year_built", "first_seen_at", "list_date", "city", "zip",
      "property_type", "stage",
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

    const result = await env.DB.prepare(query).bind(...params).all();
    return Response.json({ listings: result.results });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}

export async function onRequestPost(context) {
  try {
    const { request, env } = context;
    const body = await request.text();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await env.COLLECTOR.fetch(
        new Request("https://internal.local/api/listings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          signal: controller.signal,
        })
      );
      return response;
    } catch (err) {
      if (err.name === "AbortError") {
        return Response.json({ error: "Service timeout" }, { status: 504 });
      }
      throw err;
    } finally {
      clearTimeout(timeout);
    }
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
