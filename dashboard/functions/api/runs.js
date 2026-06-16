export async function onRequestGet(context) {
  try {
    const { env } = context;
    const runs = await env.DB.prepare(
      "SELECT * FROM collection_runs ORDER BY ran_at DESC LIMIT 10"
    ).all();
    return Response.json({ runs: runs.results });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
