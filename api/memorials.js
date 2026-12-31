
export async function onRequestGet({ env }) {
  if (!env.DB) {
    return Response.json(
      { error: "D1 binding DB is missing" },
      { status: 503 }
    );
  }

  const { results = [] } = await env.DB.prepare(
    `SELECT id, name, description, event_date, source
     FROM memorials
     WHERE approved = 1
     ORDER BY created_at DESC
     LIMIT 200`
  ).all();

  return Response.json(
    { memorials: results },
    { headers: { "Cache-Control": "no-store" } }
  );
}
