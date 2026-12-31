export async function onRequestGet({ env }) {
  try {
    if (!env.DB) {
      return Response.json(
        { error: "Database connection not found" },
        { status: 503 }
      );
    }

    const result = await env.DB.prepare(
      "SELECT * FROM memorials WHERE approved = 1 ORDER BY created_at DESC LIMIT 200"
    ).all();

    return Response.json({
      success: true,
      memorials: result.results || []
    });

  } catch (error) {
    return Response.json(
      { error: "Database query failed" },
      { status: 500 }
    );
  }
}
