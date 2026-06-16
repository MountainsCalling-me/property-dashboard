export async function onRequestGet(context) {
  try {
    const { env } = context;

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const [total, byStage, newCount, priceDrops] = await Promise.all([
      env.DB.prepare("SELECT COUNT(*) as count FROM listings").first(),
      env.DB.prepare("SELECT stage, COUNT(*) as count FROM listings GROUP BY stage").all(),
      env.DB.prepare("SELECT COUNT(*) as count FROM listings WHERE first_seen_at > ?")
        .bind(twentyFourHoursAgo).first(),
      env.DB.prepare(
        `SELECT COUNT(DISTINCT ph.listing_id) as count
         FROM price_history ph
         JOIN listings l ON ph.listing_id = l.id
         WHERE ph.recorded_at > ?
         AND l.price < (
           SELECT ph2.price FROM price_history ph2
           WHERE ph2.listing_id = l.id AND ph2.recorded_at > ?
           ORDER BY ph2.recorded_at ASC LIMIT 1
         )`
      ).bind(sevenDaysAgo, sevenDaysAgo).first(),
    ]);

    return Response.json({
      total: total.count,
      byStage: byStage.results,
      newLast24h: newCount.count,
      priceDrops7d: priceDrops?.count || 0,
    });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
