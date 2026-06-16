export async function onRequestGet(context) {
  try {
    const { params, env } = context;
    const id = params.id;

    const listing = await env.DB.prepare(
      "SELECT * FROM listings WHERE id = ?"
    ).bind(id).first();

    if (!listing) {
      return Response.json({ error: "Not found" }, { status: 404 });
    }

    const [priceHistory, statusHistory] = await Promise.all([
      env.DB.prepare(
        "SELECT * FROM price_history WHERE listing_id = ? ORDER BY recorded_at DESC"
      ).bind(id).all(),
      env.DB.prepare(
        "SELECT * FROM status_history WHERE listing_id = ? ORDER BY recorded_at DESC"
      ).bind(id).all(),
    ]);

    return Response.json({
      listing,
      priceHistory: priceHistory.results,
      statusHistory: statusHistory.results,
    });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}

async function fetchWithTimeout(fetcher, req, ms = 8000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ms);
  try {
    return await fetcher.fetch(new Request(req, { signal: controller.signal }));
  } catch (err) {
    if (err.name === "AbortError") {
      return Response.json({ error: "Service timeout" }, { status: 504 });
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export async function onRequestPatch(context) {
  try {
    const { params, request, env } = context;
    const body = await request.text();
    return await fetchWithTimeout(
      env.COLLECTOR,
      new Request(`https://internal.local/api/listings/${params.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body,
      })
    );
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}

export async function onRequestDelete(context) {
  try {
    const { params, env } = context;
    return await fetchWithTimeout(
      env.COLLECTOR,
      new Request(`https://internal.local/api/listings/${params.id}`, {
        method: "DELETE",
      })
    );
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
