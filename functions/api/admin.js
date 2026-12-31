async function isAdmin(request, env) {
  try {
    if (!env.SESSION_SECRET) return false;

    const cookie = request.headers.get("Cookie") || "";
    const match = cookie.match(/(?:^|;\s*)echo_admin=([^;]+)/);

    if (!match) return false;

    const token = decodeURIComponent(match[1]);
    const parts = token.split(".");

    if (parts.length !== 2) return false;

    const expires = Number(parts[0]);
    const signatureText = parts[1];

    if (!Number.isSafeInteger(expires)) return false;
    if (expires <= Math.floor(Date.now() / 1000)) return false;

    const encoder = new TextEncoder();

    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(env.SESSION_SECRET),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const base64 = signatureText
      .replace(/-/g, "+")
      .replace(/_/g, "/");

    const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);

    const binary = atob(padded);
    const signature = Uint8Array.from(
      binary,
      char => char.charCodeAt(0)
    );

    return await crypto.subtle.verify(
      "HMAC",
      key,
      signature,
      encoder.encode(String(expires))
    );

  } catch {
    return false;
  }
}

export async function onRequestGet({ request, env }) {
  try {
    if (!(await isAdmin(request, env))) {
      return Response.json(
        { success: false, error: "ابتدا وارد حساب مدیر شوید." },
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
