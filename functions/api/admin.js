async function isAdmin(request, env) {
  try {
    const cookie = request.headers.get("Cookie") || "";
    const match = cookie.match(/(?:^|;\s*)echo_admin=([^;]+)/);

    if (!match || !env.SESSION_SECRET) return false;

    const token = decodeURIComponent(match[1]);
    const encoder = new TextEncoder();

    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(env.SESSION_SECRET),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );

    const signature = await crypto.subtle.sign(
      "HMAC",
      key,
      encoder.encode("ECHO1819_ADMIN")
    );

    const expected = btoa(
      String.fromCharCode(...new Uint8Array(signature))
    );

    return token === expected;
  } catch {
    return false;
  }
}

export async function onRequestGet({ request, env }) {
  try {
    const authorized = await isAdmin(request, env);

    if (!authorized) {
      return Response.json(
        {
          success: false,
          error: "دسترسی غیرمجاز است"
        },
        { status: 401 }
      );
    }

    const result = await env.DB.prepare(`
      SELECT
        id,
        name,
        description,
        event_date,
        source,
        source_url,
        image_url,
        approved,
        status,
        created_at
      FROM memorials
      WHERE COALESCE(approved, 0) = 0
      ORDER BY created_at DESC
      LIMIT 500
    `).all();

    return Response.json({
      success: true,
      memorials: result.results || []
    });

  } catch (error) {
    return Response.json(
      {
        success: false,
        error: "خطا در دریافت یادمان‌ها"
      },
      { status: 500 }
    );
  }
}
